package in.fieldrevision;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import static in.fieldrevision.Problem.invalid;

@JsonIgnoreProperties(ignoreUnknown = true)
public record Inspection(
    String id, String roundId, int version, String asset, String room,
    String width, String unit, String condition, String notes, String observedAt
) {
    public void validate() {
        validId(id);
        validId(roundId);
        field(asset, 60, "Asset ID");
        field(room, 90, "Room");
        if (version != 1 && version != 2) throw invalid("Unknown checklist version.");
        if (width == null || !width.matches("[0-9]{1,5}([.][0-9]{1,3})?") || new BigDecimal(width).signum() <= 0)
            throw invalid("Enter a positive width with at most three decimal places.");
        if (unit == null || !Set.of("cm", "m", "unknown").contains(unit))
            throw invalid("Select a measurement unit.");
        if (version == 2 && !unit.equals("m")) throw invalid("New measurements use metres.");
        if (condition == null || !Set.of("Good", "Fair", "Needs repair").contains(condition))
            throw invalid("Select a equipment condition.");
        if (notes == null || notes.length() > 1000) throw invalid("Notes are limited to 1,000 characters.");
        validTime(observedAt);
    }

    // A clarified unit applies to the original number. Never rewrite the original.
    public String currentWidth(int acceptedVersion, String clarification) {
        String source = clarification == null ? unit : clarification;
        if (source.equals("unknown")) return null;
        if (acceptedVersion == 1) return width + " " + source;
        BigDecimal value = new BigDecimal(width);
        if (source.equals("cm")) value = value.movePointLeft(2);
        value = value.stripTrailingZeros();
        return value.setScale(Math.max(2, value.scale()), RoundingMode.UNNECESSARY).toPlainString() + " m";
    }

    static void validId(String value) {
        try {
            if (!UUID.fromString(value).toString().equals(value)) throw new IllegalArgumentException();
        } catch (RuntimeException e) { throw invalid("Invalid record identifier."); }
    }

    static void validTime(String value) {
        try {
            if (value == null || value.length() > 32) throw new IllegalArgumentException();
            Instant.parse(value);
        } catch (RuntimeException e) { throw invalid("Invalid date."); }
    }

    static void field(String value, int max, String label) {
        if (value == null || value.isBlank() || value.length() > max)
            throw invalid(label + " must be between 1 and " + max + " characters.");
    }
}
