package in.fieldrevision;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.TestInstance;
import jakarta.servlet.http.Cookie;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@SpringBootTest(properties="spring.datasource.url=${TEST_DB_URL:jdbc:h2:mem:tests;MODE=PostgreSQL;DB_CLOSE_DELAY=-1}")
@AutoConfigureMockMvc
class WorkspaceTest {
    @Autowired MockMvc client;
    @Autowired Registry store;
    @Autowired ObjectMapper mapper;
    static final String KEY = "only-used-in-tests";
    static String id() { return UUID.randomUUID().toString(); }

    Cookie owner;
    final Access.Viewer supervisor = new Access.Viewer("supervisor",null);

    @BeforeAll
    void setup() throws Exception {
        owner = send(null,Map.of("action","setup","key",KEY),200).getResponse().getCookie("fr_session");
        assertThat(owner).isNotNull();
        assertThat(owner.isHttpOnly()).isTrue();
    }

    MvcResult send(Cookie session,Object input,int expected) throws Exception {
        var req = post("/api/workspace").header("X-Field-Revision","1")
            .contentType("application/json").content(mapper.writeValueAsBytes(input));
        if (session != null) req.cookie(session);
        return client.perform(req).andExpect(status().is(expected)).andReturn();
    }
    void postCommand(Object input, int expected) throws Exception { send(owner,input,expected); }
    Cookie login(String user) throws Exception {
        return send(null,Map.of("action","login","username",user,"key",KEY),200)
            .getResponse().getCookie("fr_session");
    }
    String start() throws Exception {
        String id = id();
        postCommand(Map.of("action","start","id",id,"name","Lab"),200);
        return id;
    }
    void publish(String round) throws Exception {
        postCommand(Map.of("action","publish","id",round,"key",KEY),200);
    }
    Inspection make(String round, String unit) {
        return new Inspection(id(),round,1,"D-17","Lab 102","120",unit,"Good","",Instant.now().minusSeconds(3000).toString());
    }
    Registry.Receipt receipt(Inspection e) {
        return store.read(supervisor).records().stream().filter(r -> r.entry().id().equals(e.id())).findFirst().orElseThrow();
    }
    @Test void lateUploadRetainsOriginal() throws Exception {
        var entry = make(start(),"cm");
        publish(entry.roundId());
        postCommand(Map.of("action","submit","entry",entry),200);
        var r = receipt(entry);
        assertThat(r.entry()).isEqualTo(entry);
        assertThat(r.currentWidth()).isEqualTo("1.20 m");
        assertThat(r.acceptedVersion()).isEqualTo(2);
        assertThat(r.photoId()).isNull();
    }
    @Test void simultaneousRetriesSaveOnce() throws Exception {
        var entry=make(start(),"cm");
        try (var pool=Executors.newFixedThreadPool(5)) {
            List<Future<?>> jobs=new ArrayList<>();
            for(int i=0;i<10;i++) jobs.add(pool.submit(() -> {
                postCommand(Map.of("action","submit","entry",entry),200);
                return null;
            }));
            for(var job:jobs) job.get(20, TimeUnit.SECONDS);
        }
        assertThat(store.read(supervisor).records().stream().filter(r -> r.entry().id().equals(entry.id()))).hasSize(1);
        var before = receipt(entry);
        publish(entry.roundId());
        postCommand(Map.of("action","submit","entry",entry),200);
        assertThat(receipt(entry)).isEqualTo(before);
        assertThat(before.currentWidth()).isEqualTo("120 cm");
    }
    @Test void duplicateIdWithNewAnswersIsRejected() throws Exception {
        var e=make(start(),"cm");
        postCommand(Map.of("action","submit","entry",e),200);
        var change=mapper.valueToTree(e);
        ((com.fasterxml.jackson.databind.node.ObjectNode)change).put("width","130");
        postCommand(Map.of("action","submit","entry",change),409);
        assertThat(receipt(e).entry()).isEqualTo(e);
    }
    @Test void missingUnitsRequireApproval() throws Exception {
        var e=make(start(),"unknown");
        publish(e.roundId());
        postCommand(Map.of("action","submit","entry",e),200);
        assertThat(receipt(e).currentWidth()).isNull();
        postCommand(Map.of("action","resolve","id",e.id(),"unit","cm"),403);
        postCommand(Map.of("action","resolve","id",e.id(),"unit","cm","key",KEY),200);
        assertThat(receipt(e).currentWidth()).isEqualTo("1.20 m");
        assertThat(receipt(e).entry().unit()).isEqualTo("unknown");
    }
    @Test void inspectorCannotPublishOrChangePassword() throws Exception {
        var round=start();
        postCommand(Map.of("action","publish","id",round,"key","invalid"),403);
        postCommand(Map.of("action","setup","key","another-secret"),409);
        client.perform(post("/api/workspace").contentType("application/json").content("{}")).andExpect(status().isForbidden());
    }
    @Test void evidenceHasItsOwnTimestampAndRetryKey() throws Exception {
        var e=make(start(),"cm");
        publish(e.roundId());
        postCommand(Map.of("action","submit","entry",e),200);
        var bytes=new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(new java.awt.image.BufferedImage(3,2,1),"jpeg",bytes);
        var when=Instant.now().toString();
        var photo=Map.of("action","photo","id",e.id(),"photoId",id(),"photoAt",when,
            "data",Base64.getEncoder().encodeToString(bytes.toByteArray()));
        postCommand(photo,200);
        postCommand(photo,200);
        assertThat(receipt(e).photoAt()).isEqualTo(when);
        assertThat(receipt(e).entry().observedAt()).isEqualTo(e.observedAt());
        client.perform(get("/api/evidence/"+e.id()).cookie(owner)).andExpect(status().isOk()).andExpect(content().bytes(bytes.toByteArray()));
    }

    @Test void v2IsValidOnlyAfterPublicationAndUsesMetres() throws Exception {
        var round = start();
        var good = new Inspection(id(),round,2,"D-17","Lab 102","1.25","m","Good","",Instant.now().toString());
        postCommand(Map.of("action","submit","entry",good),409);
        publish(round);
        postCommand(Map.of("action","submit","entry",good),200);
        assertThat(receipt(good).currentWidth()).isEqualTo("1.25 m");
        var bad = new Inspection(id(),round,2,"D-18","Lab 102","120","cm","Good","",Instant.now().toString());
        postCommand(Map.of("action","submit","entry",bad),400);
    }

    @Test void fractionalCentimetresAreNeverRoundedAway() throws Exception {
        var e = new Inspection(id(),start(),1,"D-4","Lab 102","120.125","cm","Good","",Instant.now().toString());
        publish(e.roundId());
        postCommand(Map.of("action","submit","entry",e),200);
        assertThat(receipt(e).currentWidth()).isEqualTo("1.20125 m");
    }

    @Test void invalidWidthRejected() throws Exception {
        var e=mapper.valueToTree(make(start(),"m"));
        ((com.fasterxml.jackson.databind.node.ObjectNode)e).put("width","-10");
        postCommand(Map.of("action","submit","entry",e),400);
    }

    @Test void separatesStaffRecordsAndRevokesSessions() throws Exception {
        var round = start();
        var other = start();
        for (String user: List.of("anita","balan")) {
            postCommand(Map.of("action","invite","username",user,"id",round,"key",KEY),200);
        }
        var a = login("anita");
        var b = login("balan");
        var e = make(round,"cm");
        var upload = Map.of("action","submit","entry",e);
        send(a,upload,200);
        send(b,upload,404);
        send(b,Map.of("action","submit","entry",make(other,"cm")),404);
        send(a,Map.of("action","publish","id",round,"key",KEY),403);
        send(a,Map.of("action","invite","id",round,"username","zara","key",KEY),403);
        var mine = client.perform(get("/api/workspace").cookie(a)).andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        assertThat(mine).contains(e.id()).doesNotContain(other,"balan");
        var theirs = client.perform(get("/api/workspace").cookie(b)).andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        assertThat(theirs).doesNotContain(e.id(),"anita");
        var bytes = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(new java.awt.image.BufferedImage(3,2,1),"jpeg",bytes);
        var photo = Map.of("action","photo","id",e.id(),"origin","camera","photoId",id(),
            "photoAt",Instant.now().toString(),"data",Base64.getEncoder().encodeToString(bytes.toByteArray()));
        send(b,photo,404);
        send(a,photo,200);
        assertThat(receipt(e).origin()).isEqualTo("camera");
        client.perform(get("/api/evidence/"+e.id()).cookie(b)).andExpect(status().isNotFound());
        client.perform(get("/api/evidence/"+e.id()).cookie(a)).andExpect(status().isOk());
        postCommand(Map.of("action","disable","username","anita"),200);
        client.perform(get("/api/workspace").cookie(a)).andExpect(status().isUnauthorized());
        send(null,Map.of("action","login","username","anita","key",KEY),401);
        postCommand(Map.of("action","reset","username","anita","key",KEY,"id",other),200);
        var reassigned = login("anita");
        client.perform(get("/api/evidence/"+e.id()).cookie(reassigned)).andExpect(status().isNotFound());
        client.perform(get("/api/workspace").cookie(a)).andExpect(status().isUnauthorized());
    }

    @Test void repairRequiresSupervisorAndPreservesOriginal() throws Exception {
        String round = id();
        postCommand(Map.of("action","start","kind","Workbench","id",round,"name","Assembly"),200);
        postCommand(Map.of("action","invite","username","meera","id",round,"key",KEY),200);
        var user = login("meera");
        var e = new Inspection(id(),round,1,"W-8","Assembly","140","cm","Needs repair","Leg loose",Instant.now().toString());
        send(user,Map.of("action","submit","entry",e),200);
        var close = Map.of("action","repair","id",e.id(),"note","Replaced bracket");
        send(user,close,403);
        postCommand(close,200);
        postCommand(close,409);
        assertThat(receipt(e).entry()).isEqualTo(e);
        assertThat(receipt(e).repairNote()).isEqualTo("Replaced bracket");
        assertThat(receipt(e).inspector()).isEqualTo("meera");
        assertThat(receipt(e).repairedAt()).isNotNull();
    }

    @Test void signOutAndAccountSwitchBlockStaleWrites() throws Exception {
        var user = login("supervisor");
        client.perform(get("/api/workspace")).andExpect(status().isUnauthorized());
        client.perform(post("/api/workspace").cookie(user).header("X-Field-Revision","1")
            .header("X-Field-User","nina").contentType("application/json")
            .content(mapper.writeValueAsBytes(Map.of("action","start","id",id(),"name","Lab"))))
            .andExpect(status().isUnauthorized());
        send(user,Map.of("action","logout"),200);
        client.perform(get("/api/workspace").cookie(user)).andExpect(status().isUnauthorized());
    }

    @Test void productionBundleIsServedBySpring() throws Exception {
        org.junit.jupiter.api.Assumptions.assumeTrue(
            getClass().getResource("/static/index.html") != null, "Build the web client before packaging.");
        for (String path : List.of("/index.html","/offline.html")) {
            var html=client.perform(get(path)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
            assertThat(html).contains("Field Revision","/assets/");
            var links=java.util.regex.Pattern.compile("(?:src|href)=\"(/assets/[^\"]+)\"").matcher(html);
            int fetched=0;
            while(links.find()) {
                client.perform(get(links.group(1))).andExpect(status().isOk());
                fetched++;
            }
            assertThat(fetched).isGreaterThanOrEqualTo(2);
        }
        client.perform(get("/sw.js")).andExpect(status().isOk());
    }

    @Test void unknownEquipmentAndInvalidPhotosAreRejected() throws Exception {
        postCommand(Map.of("action","start","kind","Unknown","name","Site","id",id()),400);
        var e = make(start(),"cm");
        postCommand(Map.of("action","submit","entry",e),200);
        postCommand(Map.of("action","photo","id",e.id(),"photoId",id(),"photoAt",
            Instant.now().toString(),"data","bm90YW5pbWFnZQ=="),400);
        assertThat(receipt(e).photoId()).isNull();
    }
}
