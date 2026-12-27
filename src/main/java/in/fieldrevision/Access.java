package in.fieldrevision;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static in.fieldrevision.Problem.*;

@Service
class Access {
    static final String OWNER = "supervisor";
    static final long TTL = 43200;
    private final JdbcTemplate db;
    private final Approval approval;

    record Viewer(String username, String roundId) {
        boolean supervisor() { return OWNER.equals(username); }
        boolean sees(String inspector, String round) {
            return supervisor() || (username.equals(inspector) && roundId.equals(round));
        }
        void requireSupervisor() {
            if (!supervisor()) throw new Problem(403, "Only a supervisor can do this.");
        }
    }
    record Member(String username, String roundId, boolean enabled) {}

    Access(JdbcTemplate db, Approval approval) {
        this.db = db;
        this.approval = approval;
    }

    // The cookie holds a random opaque token. Only its digest is persisted.
    private String digest(String token) {
        try {
            byte[] bytes = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(bytes);
        } catch (NoSuchAlgorithmException ex) { throw new IllegalStateException(ex); }
    }

    private long now() { return Instant.now().getEpochSecond(); }

    Viewer viewer(String token) {
        if (!approval.configured()) return new Viewer(OWNER, null);
        if (token != null) {
            var users = db.query("""
                select l.username, s.round_id from logins l
                left join staff s on s.username=l.username
                where l.digest=? and l.expires_at>? and (l.username=? or s.enabled=true)
                """, (rs, i) -> new Viewer(rs.getString(1), rs.getString(2)), digest(token), now(), OWNER);
            if (!users.isEmpty()) return users.getFirst();
        }
        throw new Problem(401, "Sign in to this workspace.");
    }

    @Transactional
    public String begin(String username, String key, boolean setup) {
        if (setup) {
            approval.initialise(key);
            username = OWNER;
        } else if (OWNER.equals(username)) {
            try { approval.require(key); }
            catch (Problem ex) { throw denied(); }
        } else {
            checkName(username);
            boolean valid = db.query("select salt,verifier from staff where username=? and enabled=true for update",
                rs -> rs.next() && approval.matches(key, rs.getString(1), rs.getString(2)), username);
            if (!valid) throw denied();
        }
        byte[] random = new byte[32];
        new SecureRandom().nextBytes(random);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(random);
        db.update("delete from logins where expires_at<=?", now());
        db.update("insert into logins(digest,username,expires_at) values(?,?,?)", digest(token), username, now()+TTL);
        return token;
    }

    private Problem denied() { return new Problem(401, "Check your username and password."); }

    void end(String token) {
        if (token != null) db.update("delete from logins where digest=?", digest(token));
    }

    private void checkName(String username) {
        if (username == null || OWNER.equals(username) || !username.matches("[a-z][a-z0-9._-]{2,31}"))
            throw invalid("Use a unique lowercase username with 3 to 32 characters.");
    }

    List<Member> team() {
        return db.query("select username,round_id,enabled from staff order by username",
            (rs, i) -> new Member(rs.getString(1), rs.getString(2), rs.getBoolean(3)));
    }

    void manage(Registry.Command c) {
        if (!approval.configured()) throw new Problem(403, "Set up a supervisor first.");
        checkName(c.username());
        if ("disable".equals(c.action())) {
            if (db.update("update staff set enabled=false where username=?", c.username())==0) throw missing();
        } else {
            Inspection.validId(c.id());
            if (db.queryForObject("select count(*) from rounds where id=?",Integer.class,c.id())!=1) throw missing();
            var secrets = approval.credentials(c.key());
            if ("invite".equals(c.action())) {
                db.update("insert into staff(username,round_id,salt,verifier,enabled) values(?,?,?,?,true)",
                    c.username(),c.id(),secrets.salt(),secrets.verifier());
            } else if (db.update("update staff set round_id=?,salt=?,verifier=?,enabled=true where username=?",
                    c.id(),secrets.salt(),secrets.verifier(),c.username())==0) throw missing();
        }
        db.update("delete from logins where username=?", c.username());
    }
}
