package in.fieldrevision;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
class WorkspaceController {
    private final Registry registry;
    private final Access access;

    WorkspaceController(Registry registry, Access access) {
        this.registry = registry;
        this.access = access;
    }

    @GetMapping("/workspace")
    ResponseEntity<Registry.Workspace> load(@CookieValue(value="fr_session",required=false) String token) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(registry.read(access.viewer(token)));
    }

    @PostMapping(value="/workspace", consumes=MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<?> update(@RequestBody Registry.Command command,
            @CookieValue(value="fr_session", required=false) String token,
            @RequestHeader(value="X-Field-Revision", required=false) String client,
            @RequestHeader(value="X-Field-User", required=false) String expected,
            HttpServletRequest request) {
        if (!"1".equals(client)) throw new Problem(403, "Use the Field Revision workspace.");
        String action = command.action();
        if ("login".equals(action) || "setup".equals(action) || "logout".equals(action)) {
            boolean logout = "logout".equals(action);
            String fresh = logout ? "" : access.begin(command.username(),command.key(),"setup".equals(action));
            access.end(token);
            var cookie = ResponseCookie.from("fr_session",fresh).httpOnly(true).secure(request.isSecure())
                .sameSite("Strict").maxAge(logout ? 0 : Access.TTL).path("/").build();
            return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header(HttpHeaders.SET_COOKIE,cookie.toString())
                .body(logout ? Map.of("signedOut",true) : registry.read(access.viewer(fresh)));
        }
        var viewer = access.viewer(token);
        if (expected != null && !viewer.username().equals(expected))
            throw new Problem(401, "The active account changed. Reopen the workspace.");
        registry.apply(command,viewer);
        return load(token);
    }

    @GetMapping(value="/evidence/{id}", produces=MediaType.IMAGE_JPEG_VALUE)
    ResponseEntity<byte[]> evidence(@PathVariable String id,
            @CookieValue(value="fr_session",required=false) String token) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .header("X-Content-Type-Options","nosniff").body(registry.photo(id,access.viewer(token)));
    }

    @ExceptionHandler(Problem.class)
    ResponseEntity<?> problem(Problem ex) {
        return ResponseEntity.status(ex.status).contentType(MediaType.APPLICATION_JSON)
            .cacheControl(CacheControl.noStore()).body(Map.of("error", ex.getMessage()));
    }

    @ExceptionHandler(DuplicateKeyException.class)
    ResponseEntity<?> duplicate() {
        return ResponseEntity.status(409).body(Map.of("error", "That identifier already exists. Refresh before retrying."));
    }
}
