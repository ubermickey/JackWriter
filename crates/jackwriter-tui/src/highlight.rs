use ratatui::style::{Color, Modifier, Style};
use ratatui::text::{Line, Span};

// Token colors from shared-tokens (dark theme)
const HEADING: Color = Color::Rgb(79, 193, 255);
const BOLD: Color = Color::Rgb(212, 212, 212);
const ITALIC: Color = Color::Rgb(133, 133, 133);
const CODE: Color = Color::Rgb(206, 145, 120);
const LINK: Color = Color::Rgb(79, 193, 255);

/// Produce a styled ratatui `Line` from a Markdown source line.
pub fn highlight_line(text: &str) -> Line<'static> {
    // Headings
    if text.starts_with('#') {
        let _level = text.chars().take_while(|&c| c == '#').count().min(6);
        let style = Style::default()
            .fg(HEADING)
            .add_modifier(Modifier::BOLD);
        return Line::from(Span::styled(text.to_string(), style));
    }

    // Blockquote
    if text.starts_with('>') {
        return Line::from(Span::styled(
            text.to_string(),
            Style::default().fg(ITALIC),
        ));
    }

    // Inline formatting: scan for **bold**, *italic*, `code`, [links](url)
    let mut spans = Vec::new();
    let chars: Vec<char> = text.chars().collect();
    let mut i = 0;
    let mut buf = String::new();
    let default_style = Style::default().fg(Color::Rgb(212, 212, 212));

    while i < chars.len() {
        // Inline code: `...`
        if chars[i] == '`' {
            if !buf.is_empty() {
                spans.push(Span::styled(buf.clone(), default_style));
                buf.clear();
            }
            i += 1;
            let mut code = String::from("`");
            while i < chars.len() && chars[i] != '`' {
                code.push(chars[i]);
                i += 1;
            }
            if i < chars.len() {
                code.push('`');
                i += 1;
            }
            spans.push(Span::styled(code, Style::default().fg(CODE)));
            continue;
        }

        // Bold: **...**
        if i + 1 < chars.len() && chars[i] == '*' && chars[i + 1] == '*' {
            if !buf.is_empty() {
                spans.push(Span::styled(buf.clone(), default_style));
                buf.clear();
            }
            i += 2;
            let mut bold = String::from("**");
            while i < chars.len() {
                if i + 1 < chars.len() && chars[i] == '*' && chars[i + 1] == '*' {
                    bold.push_str("**");
                    i += 2;
                    break;
                }
                bold.push(chars[i]);
                i += 1;
            }
            spans.push(Span::styled(
                bold,
                Style::default().fg(BOLD).add_modifier(Modifier::BOLD),
            ));
            continue;
        }

        // Italic: *...*
        if chars[i] == '*' {
            if !buf.is_empty() {
                spans.push(Span::styled(buf.clone(), default_style));
                buf.clear();
            }
            i += 1;
            let mut italic = String::from("*");
            while i < chars.len() && chars[i] != '*' {
                italic.push(chars[i]);
                i += 1;
            }
            if i < chars.len() {
                italic.push('*');
                i += 1;
            }
            spans.push(Span::styled(
                italic,
                Style::default()
                    .fg(ITALIC)
                    .add_modifier(Modifier::ITALIC),
            ));
            continue;
        }

        // Link: [text](url)
        if chars[i] == '[' {
            if !buf.is_empty() {
                spans.push(Span::styled(buf.clone(), default_style));
                buf.clear();
            }
            let mut link = String::from("[");
            i += 1;
            while i < chars.len() && chars[i] != ']' {
                link.push(chars[i]);
                i += 1;
            }
            if i < chars.len() {
                link.push(']');
                i += 1;
            }
            if i < chars.len() && chars[i] == '(' {
                link.push('(');
                i += 1;
                while i < chars.len() && chars[i] != ')' {
                    link.push(chars[i]);
                    i += 1;
                }
                if i < chars.len() {
                    link.push(')');
                    i += 1;
                }
            }
            spans.push(Span::styled(
                link,
                Style::default()
                    .fg(LINK)
                    .add_modifier(Modifier::UNDERLINED),
            ));
            continue;
        }

        buf.push(chars[i]);
        i += 1;
    }

    if !buf.is_empty() {
        spans.push(Span::styled(buf, default_style));
    }

    if spans.is_empty() {
        Line::from(Span::styled(String::new(), default_style))
    } else {
        Line::from(spans)
    }
}
