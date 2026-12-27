package in.fieldrevision;

final class Problem extends RuntimeException {
    final int status;
    Problem(int status, String message) {
        super(message);
        this.status = status;
    }
    static Problem invalid(String message) { return new Problem(400, message); }
    static Problem conflict(String message) { return new Problem(409, message); }
    static Problem missing() { return new Problem(404, "Record not found."); }
}
