use ratatui::layout::Rect;
use ratatui::style::{Color, Style};
use ratatui::text::{Line, Span};
use ratatui::widgets::Paragraph;
use ratatui::Frame;

use crate::editor::EditorBuffer;

// Token colors (dark theme)
const BG: Color = Color::Rgb(37, 37, 38);
const FG: Color = Color::Rgb(212, 212, 212);
const MODIFIED: Color = Color::Rgb(204, 167, 0);
const SAVED: Color = Color::Rgb(137, 209, 133);

pub fn render(frame: &mut Frame, area: Rect, buf: &EditorBuffer) {
    let status_text = if buf.modified { "Modified" } else { "Saved" };
    let status_color = if buf.modified { MODIFIED } else { SAVED };

    let wc = buf.word_count();
    let cc = buf.char_count();
    let reading_mins = wc / 250;

    let line = Line::from(vec![
        Span::styled(
            format!(" {} ", buf.filename),
            Style::default().fg(FG).bg(BG),
        ),
        Span::styled(
            format!("│ Ln {}, Col {} ", buf.cursor_row + 1, buf.cursor_col + 1),
            Style::default().fg(FG).bg(BG),
        ),
        Span::styled(
            format!("│ Words: {} │ Chars: {} │ ~{}min read ", wc, cc, reading_mins),
            Style::default().fg(FG).bg(BG),
        ),
        Span::styled(
            format!("│ {} ", status_text),
            Style::default().fg(status_color).bg(BG),
        ),
    ]);

    let widget = Paragraph::new(line).style(Style::default().bg(BG));
    frame.render_widget(widget, area);
}
