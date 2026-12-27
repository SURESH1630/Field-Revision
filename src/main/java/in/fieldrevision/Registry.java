package in.fieldrevision;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.*;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static in.fieldrevision.Inspection.*;
import static in.fieldrevision.Problem.*;

@Service
class Registry {
    static final String EXAMPLE = "00000000-0000-4000-8000-000000000001";
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final Approval approval;

    private final Access access;
    Registry(JdbcTemplate db, ObjectMapper json, Approval approval, Access access) {
        this.access = access;
        this.db = db;
        this.json = json;
        this.approval = approval;
    }

    record Round(String id, String name, String createdAt, String publishedAt, String kind) {}
    record Receipt(Inspection entry, String receivedAt, int acceptedVersion, String resolvedUnit,
                   String resolvedAt, String currentWidth, String photoAt, String photoId, String photoReceivedAt,
                   String inspector, String repairNote, String repairedAt, String origin) {}
    record Workspace(List<Round> rounds, List<Receipt> records, boolean configured, Access.Viewer viewer, List<Access.Member> staff) {}
    record Command(String action, String id, String name, Inspection entry, String unit, String key,
                   String photoId, String photoAt, String data, String username, String kind,
                   String note, String origin) {}

    private String encode(Inspection e) {
        try { return json.writeValueAsString(e); }
        catch (JsonProcessingException ex) { throw new IllegalArgumentException(ex); }
    }
    private Inspection decode(String original) {
        try { return json.readValue(original, Inspection.class); }
        catch (JsonProcessingException ex) { throw new IllegalStateException(ex); }
    }

    @Bean
    ApplicationRunner initialiseExample() {
        return args -> {
            if (db.queryForObject("select count(*) from rounds", Integer.class) > 0) return;
            var now = Instant.now();
            db.update("insert into rounds(id,name,created_at) values (?,?,?)", EXAMPLE,
                "Engineering Block", now.minusSeconds(172800).toString());
            String[][] examples = {
                {"D-204", "Computer Lab 2", "120", "cm", "Good", "Stable frame. The work surface and cable opening are clear."},
                {"D-203", "Computer Lab 2", "110", "unknown", "Fair", "Light scratch along the front edge. Check the unit in the workshop log."},
                {"D-202", "Computer Lab 2", "120", "cm", "Good", ""},
                {"D-105", "Electronics Lab", "135", "cm", "Needs repair", "Left foot is loose. Sent to maintenance."},
                {"D-104", "Electronics Lab", "135", "cm", "Good", ""},
                {"D-103", "Electronics Lab", "115", "cm", "Fair", "Minor edge wear."}
            };
            long[] ages = {720, 2100, 5400, 12840, 88500, 91200};
            for (int i=0; i<examples.length; i++) {
                String[] row = examples[i];
                String id = "00000000-0000-4000-8000-00000000001" + i;
                var e = new Inspection(id, EXAMPLE, 1, row[0], row[1], row[2], row[3], row[4],
                    row[5], now.minusSeconds(ages[i]).toString());
                db.update("insert into inspections(id,round_id,original,received_at,accepted_version) values (?,?,?,?,1)",
                    id, EXAMPLE, encode(e), e.observedAt());
            }
        };
    }

    @Transactional(readOnly=true)
    public Workspace read(Access.Viewer user) {
        boolean all = user.supervisor();
        String filter = all ? "" : " where id=?";
        var rounds = db.query("select * from rounds" + filter + " order by created_at desc",
            (rs, i) -> new Round(rs.getString("id"), rs.getString("name"), rs.getString("created_at"),
                rs.getString("published_at"), rs.getString("kind")),
            all ? new Object[0] : new Object[]{user.roundId()});
        filter = all ? "" : " where i.inspector=? and i.round_id=?";
        var rows = db.query("""
            select i.*, p.upload_id, p.selected_at, p.received_at as saved, p.origin
            from inspections i left join evidence p on p.record_id=i.id
            """ + filter + " order by i.received_at desc", (rs, i) -> {
                Inspection e = decode(rs.getString("original"));
                int version = rs.getInt("accepted_version");
                String unit = rs.getString("resolved_unit");
                return new Receipt(e, rs.getString("received_at"), version, unit, rs.getString("resolved_at"),
                    e.currentWidth(version, unit), rs.getString("selected_at"), rs.getString("upload_id"),
                    rs.getString("saved"), rs.getString("inspector"), rs.getString("repair_note"),
                    rs.getString("repaired_at"), rs.getString("origin"));
            }, all ? new Object[0] : new Object[]{user.username(),user.roundId()});
        return new Workspace(rounds,rows,approval.configured(),user,all ? access.team() : List.of());
    }

    @Transactional
    public void apply(Command c, Access.Viewer viewer) {
        if (c.action() == null) throw invalid("Action required.");
        if (!Set.of("submit","photo").contains(c.action())) viewer.requireSupervisor();
        switch(c.action()) {
            case "invite","reset","disable" -> access.manage(c);
            case "repair" -> {
                field(c.note(),600,"Repair note");
                var e = lockEntry(c.id());
                if (!e.condition().equals("Needs repair")) throw conflict("No repair requested.");
                if (db.update("update inspections set repair_note=?,repaired_at=? where id=? and repaired_at is null",
                    c.note().strip(),now(),c.id()) != 1) throw conflict("Repair already closed.");
            }
            case "start" -> {
                validId(c.id());
                field(c.name(), 90, "Round name");
                String kind = c.kind()==null ? "Desk" : c.kind();
                if (!Set.of("Desk","Cabinet","Workbench").contains(kind)) throw invalid("Unknown template.");
                db.update("insert into rounds(id,name,created_at,kind) values(?,?,?,?)",c.id(),c.name().strip(),now(),kind);
            }
            case "publish" -> {
                approval.require(c.key());
                validId(c.id());
                int written = db.update("update rounds set published_at=? where id=? and published_at is null", now(), c.id());
                if (written == 0) throw conflict("This round has already changed. Refresh the checklist.");
            }
            case "resolve" -> {
                approval.require(c.key());
                if (!"cm".equals(c.unit()) && !"m".equals(c.unit())) throw invalid("Select cm or m.");
                var e = lockEntry(c.id());
                if (!e.unit().equals("unknown")) throw conflict("The original already has a unit.");
                if (db.update("update inspections set resolved_unit=?,resolved_at=? where id=? and resolved_unit is null",
                    c.unit(), now(), c.id()) != 1) throw conflict("Another supervisor has already confirmed the unit.");
            }
            case "submit" -> submit(c.entry(),viewer);
            case "photo" -> attach(c,viewer);
            default -> throw invalid("Unknown action.");
        }
    }

    private void submit(Inspection entry, Access.Viewer viewer) {
        if (entry == null) throw invalid("Missing inspection.");
        entry.validate();
        if (!viewer.supervisor() && !entry.roundId().equals(viewer.roundId())) throw missing();
        // Serialize publishing and receipt within a round. Retry uses the first receipt's version.
        var versions = db.query("select published_at from rounds where id=? for update",
            (rs, i) -> rs.getString(1)==null ? 1 : 2, entry.roundId());
        if (versions.isEmpty()) throw missing();
        int version = versions.getFirst();
        if (entry.version() > version) throw conflict("This checklist is newer than the server copy.");
        var previous = db.query("select original,inspector,round_id from inspections where id=?", (rs,i) -> {
            if (!viewer.sees(rs.getString(2),rs.getString(3))) throw missing();
            return rs.getString(1);
        },entry.id());
        if (!previous.isEmpty()) {
            if (!entry.equals(decode(previous.getFirst()))) throw conflict("That ID already has different answers. The original was kept.");
            return;
        }
        db.update("insert into inspections(id,round_id,original,received_at,accepted_version,inspector) values (?,?,?,?,?,?)",
            entry.id(),entry.roundId(),encode(entry),now(),version,viewer.username());
    }

    private Inspection lockEntry(String id) {
        validId(id);
        var list = db.query("select original from inspections where id=? for update",
            (rs,i) -> decode(rs.getString(1)), id);
        if (list.isEmpty()) throw missing();
        return list.getFirst();
    }

    private void checkReader(String id, Access.Viewer viewer) {
        if (!viewer.supervisor() && db.queryForObject(
                "select count(*) from inspections where id=? and inspector=? and round_id=?",
                Integer.class,id,viewer.username(),viewer.roundId())!=1) throw missing();
    }

    private void attach(Command c, Access.Viewer viewer) {
        validId(c.photoId());
        validTime(c.photoAt());
        checkReader(c.id(),viewer);
        lockEntry(c.id());
        String origin = c.origin()==null ? "upload" : c.origin();
        if (!Set.of("upload","camera").contains(origin)) throw invalid("Unknown image source.");
        if (c.data() == null || c.data().length() > 1800000) throw invalid("Choose a smaller photo.");
        byte[] bytes;
        try { bytes = Base64.getDecoder().decode(c.data()); }
        catch (IllegalArgumentException ex) { throw invalid("Cannot read image."); }
        if (bytes.length < 8 || bytes[0] != -1 || bytes[1] != -40 || bytes[2] != -1 ||
            bytes[bytes.length-2] != -1 || bytes[bytes.length-1] != -39) throw invalid("A JPEG is required.");
        var matches = db.query("select upload_id, jpeg, selected_at, origin from evidence where record_id=?", (rs,i) ->
            rs.getString(1).equals(c.photoId()) && Arrays.equals(bytes,rs.getBytes(2)) && rs.getString(3).equals(c.photoAt())
                && rs.getString(4).equals(origin),c.id());
        if (!matches.isEmpty()) {
            if (!matches.getFirst()) throw conflict("A different photo is already attached.");
            return;
        }
        db.update("insert into evidence(record_id,upload_id,selected_at,received_at,jpeg,origin) values (?,?,?,?,?,?)",
            c.id(),c.photoId(),c.photoAt(),now(),bytes,origin);
    }

    byte[] photo(String id, Access.Viewer viewer) {
        checkReader(id,viewer);
        validId(id);
        return db.query("select jpeg from evidence where record_id=?", (rs, i) -> rs.getBytes(1), id)
            .stream().findFirst().orElseThrow(Problem::missing);
    }

    private String now() { return Instant.now().toString(); }
}
