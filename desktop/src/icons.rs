use eframe::egui::{self, Color32, CornerRadius, Pos2, Rect, Stroke, Vec2};

/// Converts standard non-premultiplied CSS-like RGBA (0..255) into valid egui premultiplied Color32.
pub const fn rgba(r: u8, g: u8, b: u8, a: u8) -> Color32 {
    let af = a as u16;
    Color32::from_rgba_premultiplied(
        ((r as u16 * af + 127) / 255) as u8,
        ((g as u16 * af + 127) / 255) as u8,
        ((b as u16 * af + 127) / 255) as u8,
        a,
    )
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Icon {
    Compass,
    Upload,
    HardDrive,
    PanelClose,
    PanelOpen,
    Search,
    Refresh,
    StarFilled,
    StarOutline,
    Message,
    Download,
    Usb,
    ExternalLink,
    Trash,
    Disc,
    Check,
    Alert,
    Folder,
    Package,
    Users,
}

/// Draws a crisp Lucide-inspired vector icon centered inside `rect`.
pub fn paint_icon(painter: &egui::Painter, rect: Rect, icon: Icon, color: Color32) {
    let c = rect.center();
    let s = rect.width().min(rect.height());
    let u = s / 24.0; // normalized 24x24 Lucide grid
    let p = |x: f32, y: f32| Pos2::new(c.x + (x - 12.0) * u, c.y + (y - 12.0) * u);
    let sw = (1.75 * u).clamp(1.15, 2.2);
    let stroke = Stroke::new(sw, color);

    match icon {
        Icon::Compass => {
            painter.circle_stroke(c, 9.5 * u, stroke);
            let pts = vec![p(16.2, 7.8), p(14.1, 14.1), p(7.8, 16.2), p(9.9, 9.9)];
            painter.add(egui::Shape::closed_line(pts, stroke));
        }
        Icon::Upload => {
            painter.line_segment([p(12.0, 15.0), p(12.0, 4.0)], stroke);
            painter.line_segment([p(7.5, 8.5), p(12.0, 4.0)], stroke);
            painter.line_segment([p(16.5, 8.5), p(12.0, 4.0)], stroke);
            painter.line_segment([p(4.0, 15.0), p(4.0, 18.5)], stroke);
            painter.line_segment([p(4.0, 18.5), p(20.0, 18.5)], stroke);
            painter.line_segment([p(20.0, 18.5), p(20.0, 15.0)], stroke);
        }
        Icon::HardDrive => {
            let box_r = Rect::from_min_max(p(3.5, 13.0), p(20.5, 20.0));
            painter.rect_stroke(box_r, CornerRadius::same((2.5 * u).round() as u8), stroke, egui::StrokeKind::Inside);
            painter.line_segment([p(4.5, 13.0), p(7.2, 5.5)], stroke);
            painter.line_segment([p(19.5, 13.0), p(16.8, 5.5)], stroke);
            painter.line_segment([p(7.2, 5.5), p(16.8, 5.5)], stroke);
            painter.circle_filled(p(7.5, 16.5), 1.1 * u, color);
            painter.circle_filled(p(11.0, 16.5), 1.1 * u, color);
        }
        Icon::PanelClose => {
            let r = Rect::from_min_max(p(3.5, 4.0), p(20.5, 20.0));
            painter.rect_stroke(r, CornerRadius::same((2.5 * u).round() as u8), stroke, egui::StrokeKind::Inside);
            painter.line_segment([p(9.0, 4.0), p(9.0, 20.0)], stroke);
            painter.line_segment([p(15.5, 9.5), p(13.0, 12.0)], stroke);
            painter.line_segment([p(13.0, 12.0), p(15.5, 14.5)], stroke);
        }
        Icon::PanelOpen => {
            let r = Rect::from_min_max(p(3.5, 4.0), p(20.5, 20.0));
            painter.rect_stroke(r, CornerRadius::same((2.5 * u).round() as u8), stroke, egui::StrokeKind::Inside);
            painter.line_segment([p(9.0, 4.0), p(9.0, 20.0)], stroke);
            painter.line_segment([p(13.5, 9.5), p(16.0, 12.0)], stroke);
            painter.line_segment([p(16.0, 12.0), p(13.5, 14.5)], stroke);
        }
        Icon::Search => {
            painter.circle_stroke(p(10.5, 10.5), 6.5 * u, stroke);
            painter.line_segment([p(15.5, 15.5), p(20.2, 20.2)], stroke);
        }
        Icon::Refresh => {
            // Circular arrow arc approximated cleanly
            let segs = 14;
            let r = 7.5 * u;
            let mut pts = Vec::with_capacity(segs + 1);
            for i in 0..=segs {
                let ang = -0.5 + (i as f32 / segs as f32) * 5.0;
                pts.push(Pos2::new(c.x + r * ang.cos(), c.y + r * ang.sin()));
            }
            painter.add(egui::Shape::line(pts, stroke));
            let tip = Pos2::new(c.x + r * (-0.5_f32).cos(), c.y + r * (-0.5_f32).sin());
            painter.line_segment([tip, Pos2::new(tip.x - 4.2 * u, tip.y - 0.6 * u)], stroke);
            painter.line_segment([tip, Pos2::new(tip.x + 0.6 * u, tip.y - 4.2 * u)], stroke);
        }
        Icon::StarFilled | Icon::StarOutline => {
            let mut pts = Vec::with_capacity(10);
            for i in 0..10 {
                let ang = -std::f32::consts::FRAC_PI_2 + (i as f32) * std::f32::consts::PI / 5.0;
                let rad = if i % 2 == 0 { 9.2 * u } else { 4.2 * u };
                pts.push(Pos2::new(c.x + rad * ang.cos(), c.y + rad * ang.sin()));
            }
            if icon == Icon::StarFilled {
                // Convex fan from center avoids concave polygon glitches
                for i in 0..10 {
                    let a = pts[i];
                    let b = pts[(i + 1) % 10];
                    painter.add(egui::Shape::convex_polygon(
                        vec![c, a, b],
                        color,
                        Stroke::NONE,
                    ));
                }
            } else {
                painter.add(egui::Shape::closed_line(pts, stroke));
            }
        }
        Icon::Message => {
            let pts = vec![
                p(4.5, 5.5),
                p(19.5, 5.5),
                p(19.5, 16.0),
                p(9.5, 16.0),
                p(5.0, 19.8),
                p(5.5, 16.0),
                p(4.5, 16.0),
            ];
            painter.add(egui::Shape::closed_line(pts, stroke));
        }
        Icon::Download => {
            painter.line_segment([p(12.0, 4.0), p(12.0, 15.0)], stroke);
            painter.line_segment([p(7.5, 10.5), p(12.0, 15.0)], stroke);
            painter.line_segment([p(16.5, 10.5), p(12.0, 15.0)], stroke);
            painter.line_segment([p(4.5, 19.0), p(19.5, 19.0)], stroke);
        }
        Icon::Usb => {
            // Main stem + arrow tip
            painter.line_segment([p(12.0, 19.5), p(12.0, 4.5)], stroke);
            painter.line_segment([p(9.2, 7.2), p(12.0, 4.5)], stroke);
            painter.line_segment([p(14.8, 7.2), p(12.0, 4.5)], stroke);
            painter.circle_filled(p(12.0, 19.5), 2.1 * u, color);
            // Left branch -> circle
            painter.line_segment([p(12.0, 14.5), p(7.2, 11.2)], stroke);
            painter.line_segment([p(7.2, 11.2), p(7.2, 8.8)], stroke);
            painter.circle_filled(p(7.2, 8.2), 1.6 * u, color);
            // Right branch -> square
            painter.line_segment([p(12.0, 12.8), p(16.8, 10.0)], stroke);
            painter.line_segment([p(16.8, 10.0), p(16.8, 8.0)], stroke);
            painter.rect_filled(
                Rect::from_center_size(p(16.8, 7.6), Vec2::splat(3.0 * u)),
                CornerRadius::ZERO,
                color,
            );
        }
        Icon::ExternalLink => {
            painter.line_segment([p(14.5, 4.5), p(19.5, 4.5)], stroke);
            painter.line_segment([p(19.5, 4.5), p(19.5, 9.5)], stroke);
            painter.line_segment([p(10.5, 13.5), p(19.5, 4.5)], stroke);
            painter.line_segment([p(11.0, 6.0), p(5.0, 6.0)], stroke);
            painter.line_segment([p(5.0, 6.0), p(5.0, 19.0)], stroke);
            painter.line_segment([p(5.0, 19.0), p(18.0, 19.0)], stroke);
            painter.line_segment([p(18.0, 19.0), p(18.0, 13.0)], stroke);
        }
        Icon::Trash => {
            painter.line_segment([p(4.0, 6.5), p(20.0, 6.5)], stroke);
            painter.line_segment([p(9.0, 6.5), p(9.0, 4.0)], stroke);
            painter.line_segment([p(9.0, 4.0), p(15.0, 4.0)], stroke);
            painter.line_segment([p(15.0, 4.0), p(15.0, 6.5)], stroke);
            painter.line_segment([p(6.5, 6.5), p(7.5, 19.5)], stroke);
            painter.line_segment([p(7.5, 19.5), p(16.5, 19.5)], stroke);
            painter.line_segment([p(16.5, 19.5), p(17.5, 6.5)], stroke);
            painter.line_segment([p(10.2, 10.0), p(10.5, 16.0)], stroke);
            painter.line_segment([p(13.8, 10.0), p(13.5, 16.0)], stroke);
        }
        Icon::Disc => {
            painter.circle_stroke(c, 9.0 * u, stroke);
            painter.circle_stroke(c, 5.5 * u, Stroke::new((1.0 * u).max(0.8), rgba(color.r(), color.g(), color.b(), 90)));
            painter.circle_stroke(c, 2.6 * u, stroke);
        }
        Icon::Check => {
            painter.line_segment([p(5.0, 12.5), p(10.0, 17.5)], stroke);
            painter.line_segment([p(10.0, 17.5), p(19.2, 7.2)], stroke);
        }
        Icon::Alert => {
            painter.circle_stroke(c, 9.2 * u, stroke);
            painter.line_segment([p(12.0, 7.5), p(12.0, 13.0)], stroke);
            painter.circle_filled(p(12.0, 16.2), 1.2 * u, color);
        }
        Icon::Folder => {
            let pts = vec![
                p(3.5, 6.0),
                p(9.5, 6.0),
                p(11.5, 8.5),
                p(20.5, 8.5),
                p(20.5, 18.5),
                p(3.5, 18.5),
            ];
            painter.add(egui::Shape::closed_line(pts, stroke));
        }
        Icon::Package => {
            let pts = vec![
                p(12.0, 3.0),
                p(20.0, 7.5),
                p(20.0, 16.5),
                p(12.0, 21.0),
                p(4.0, 16.5),
                p(4.0, 7.5),
            ];
            painter.add(egui::Shape::closed_line(pts, stroke));
            painter.line_segment([p(4.0, 7.5), p(12.0, 12.0)], stroke);
            painter.line_segment([p(20.0, 7.5), p(12.0, 12.0)], stroke);
            painter.line_segment([p(12.0, 12.0), p(12.0, 21.0)], stroke);
        }
        Icon::Users => {
            painter.circle_stroke(p(9.0, 8.0), 3.3 * u, stroke);
            painter.line_segment([p(3.5, 19.0), p(5.0, 15.2)], stroke);
            painter.line_segment([p(5.0, 15.2), p(13.0, 15.2)], stroke);
            painter.line_segment([p(13.0, 15.2), p(14.5, 19.0)], stroke);
            painter.circle_stroke(p(16.2, 8.8), 2.5 * u, stroke);
            painter.line_segment([p(15.2, 15.0), p(19.0, 15.0)], stroke);
            painter.line_segment([p(19.0, 15.0), p(20.5, 19.0)], stroke);
        }
    }
}

/// Draws the signature Paradiddle Studio circular drum/sticks mark.
pub fn paint_brand_mark(painter: &egui::Painter, rect: Rect, primary: Color32, accent: Color32) {
    let c = rect.center();
    let s = rect.width().min(rect.height());
    let r = s * 0.43;
    painter.circle_stroke(c, r, Stroke::new((s * 0.082).clamp(1.4, 2.2), primary));
    let off = r * 0.56;
    let sticks = rgba(244, 244, 245, 115);
    painter.line_segment(
        [Pos2::new(c.x - off, c.y - off), Pos2::new(c.x + off, c.y + off)],
        Stroke::new((s * 0.065).clamp(1.1, 1.8), sticks),
    );
    painter.line_segment(
        [Pos2::new(c.x + off, c.y - off), Pos2::new(c.x - off, c.y + off)],
        Stroke::new((s * 0.065).clamp(1.1, 1.8), sticks),
    );
    painter.circle_filled(c, s * 0.16, accent);
}
