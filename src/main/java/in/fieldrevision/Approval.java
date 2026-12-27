package in.fieldrevision;

import java.security.*;
import java.util.Base64;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import static in.fieldrevision.Problem.*;

@Service
final class Approval {
    private final JdbcTemplate db;
    Approval(JdbcTemplate db) { this.db = db; }

    boolean configured() {
        return db.queryForObject("select count(*) from approval", Integer.class) > 0;
    }

    record Credentials(String salt, String verifier) {}

    Credentials credentials(String key) {
        if (key == null || key.length() < 8 || key.length() > 100 || key.isBlank())
            throw invalid("Choose a supervisor password of 8 to 100 characters.");

        byte[] salt = new byte[24];
        new SecureRandom().nextBytes(salt);
        return new Credentials(
            Base64.getEncoder().encodeToString(salt), Base64.getEncoder().encodeToString(derive(key, salt)));
    }

    void initialise(String key) {
        if (configured()) throw conflict("A supervisor password is already set.");
        var pair = credentials(key);
        db.update("insert into approval values (1,?,?)", pair.salt(), pair.verifier());
    }

    boolean matches(String value, String salt, String stored) {
        return value != null && value.length() <= 100 && MessageDigest.isEqual(
            Base64.getDecoder().decode(stored), derive(value, Base64.getDecoder().decode(salt)));
    }

    void require(String key) {
        boolean ok = key != null && key.length() <= 100 && db.query(
            "select salt,verifier from approval where id=1",
            rs -> rs.next() && matches(key, rs.getString(1), rs.getString(2)));
        if (!ok) throw new Problem(403, "Supervisor password required. Check your password and try again.");
    }

    private byte[] derive(String value, byte[] salt) {
        try {
            var spec = new PBEKeySpec(value.toCharArray(), salt, 600000, 256);
            return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
        } catch (GeneralSecurityException ex) { throw new IllegalStateException(ex); }
    }
}
