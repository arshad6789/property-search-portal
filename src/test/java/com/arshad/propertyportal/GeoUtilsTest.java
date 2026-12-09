package com.arshad.propertyportal;

import com.arshad.propertyportal.service.GeoUtils;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

class GeoUtilsTest {

    @Test
    void distanceKochiToThiruvananthapuramIsAbout170Km() {
        double km = GeoUtils.haversineKm(9.9816, 76.2999, 8.5241, 76.9366);
        assertThat(km).isCloseTo(174, within(6.0));
    }

    @Test
    void distanceToSelfIsZero() {
        assertThat(GeoUtils.haversineKm(9.5, 76.3, 9.5, 76.3)).isZero();
    }

    @Test
    void boundingBoxContainsTheCircle() {
        double[] box = GeoUtils.boundingBox(9.98, 76.29, 10);
        assertThat(box[0]).isLessThan(9.98);
        assertThat(box[1]).isGreaterThan(9.98);
        assertThat(GeoUtils.haversineKm(9.98, 76.29, box[1], 76.29)).isCloseTo(10, within(0.01));
    }
}
