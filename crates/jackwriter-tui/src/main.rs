mod api_client;
mod editor;
mod highlight;
mod statusbar;

use std::io;
use std::time::Duration;

use crossterm::event::{self, Event, KeyCode, KeyModifiers};
use crossterm::terminal::{
    disable_raw_mode, enable_raw_mode, EnterAlternateScreen, LeaveAlternateScreen,
};
use crossterm::ExecutableCommand;
use ratatui::layout::{Constraint, Direction, Layout};
use ratatui::style::{Color, Style};
use ratatui::text::Span;
use ratatui::widgets::Paragraph;
use ratatui::Terminal;

use api_client::DaemonClient;
use editor::EditorBuffer;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let filename = args.get(1).cloned().unwrap_or_else(|| "untitled.md".to_string());

    if let Err(e) = run(&filename) {
        eprintln!("Error: {e}");
        std::process::exit(1);
    }
}

fn run(filename: &str) -> Result<(), Box<dyn std::error::Error>> {
    // Setup terminal
    enable_raw_mode()?;
    io::stdout().execute(EnterAlternateScreen)?;
    let backend = ratatui::backend::CrosstermBackend::new(io::stdout());
    let mut terminal = Terminal::new(backend)?;

    let mut buf = EditorBuffer::new(filename);
    let client = DaemonClient::new("http://127.0.0.1:7711");

    // Load from daemon, fall back to local file
    match client.get_or_create(filename) {
        Ok((id, content)) => {
            buf.doc_id = Some(id);
            buf.load_content(&content);
        }
        Err(_) => {
            if std::path::Path::new(filename).exists() {
                let content = std::fs::read_to_string(filename)?;
                buf.load_content(&content);
            }
        }
    }

    let result = event_loop(&mut terminal, &mut buf, &client);

    // Restore terminal
    disable_raw_mode()?;
    io::stdout().execute(LeaveAlternateScreen)?;

    result
}

fn event_loop(
    terminal: &mut Terminal<ratatui::backend::CrosstermBackend<io::Stdout>>,
    buf: &mut EditorBuffer,
    client: &DaemonClient,
) -> Result<(), Box<dyn std::error::Error>> {
    let mut message: Option<String> = None;

    loop {
        terminal.draw(|frame| {
            let size = frame.area();
            let chunks = Layout::default()
                .direction(Direction::Vertical)
                .constraints([
                    Constraint::Min(1),
                    Constraint::Length(1),
                    Constraint::Length(1),
                ])
                .split(size);

            let editor_area = chunks[0];
            let status_area = chunks[1];
            let help_area = chunks[2];

            // Update scroll
            buf.ensure_visible(editor_area.height as usize);

            // Render editor lines with syntax highlighting
            let visible_lines: Vec<ratatui::text::Line> = buf
                .lines
                .iter()
                .skip(buf.scroll_offset)
                .take(editor_area.height as usize)
                .map(|line| highlight::highlight_line(line))
                .collect();

            let editor = Paragraph::new(visible_lines)
                .style(Style::default().bg(Color::Rgb(30, 30, 30)));
            frame.render_widget(editor, editor_area);

            // Cursor position
            let cursor_x = editor_area.x + buf.cursor_col as u16;
            let cursor_y = editor_area.y + (buf.cursor_row - buf.scroll_offset) as u16;
            frame.set_cursor_position((cursor_x, cursor_y));

            // Status bar
            statusbar::render(frame, status_area, buf);

            // Help line
            let help_text = if let Some(ref msg) = message {
                msg.clone()
            } else {
                "Ctrl+S Save │ Ctrl+Q Quit │ Tab Indent".to_string()
            };
            let help = Paragraph::new(Span::styled(
                format!(" {}", help_text),
                Style::default()
                    .fg(Color::Rgb(133, 133, 133))
                    .bg(Color::Rgb(30, 30, 30)),
            ));
            frame.render_widget(help, help_area);
        })?;

        // Clear transient messages
        message = None;

        if event::poll(Duration::from_millis(50))? {
            if let Event::Key(key) = event::read()? {
                match (key.modifiers, key.code) {
                    // Quit
                    (KeyModifiers::CONTROL, KeyCode::Char('q')) => {
                        if buf.modified {
                            message = Some("Unsaved changes! Press Ctrl+Q again to quit.".into());
                            // Render the warning, then wait for another key
                            terminal.draw(|frame| {
                                let size = frame.area();
                                let chunks = Layout::default()
                                    .direction(Direction::Vertical)
                                    .constraints([
                                        Constraint::Min(1),
                                        Constraint::Length(1),
                                        Constraint::Length(1),
                                    ])
                                    .split(size);
                                let help = Paragraph::new(Span::styled(
                                    " Unsaved changes! Press Ctrl+Q again to quit, or any other key to cancel.",
                                    Style::default().fg(Color::Rgb(244, 135, 113)).bg(Color::Rgb(30, 30, 30)),
                                ));
                                frame.render_widget(help, chunks[2]);
                            })?;
                            if let Event::Key(k2) = event::read()? {
                                if k2.modifiers == KeyModifiers::CONTROL
                                    && k2.code == KeyCode::Char('q')
                                {
                                    break;
                                }
                            }
                            continue;
                        }
                        break;
                    }

                    // Save
                    (KeyModifiers::CONTROL, KeyCode::Char('s')) => {
                        if let Some(ref id) = buf.doc_id {
                            match client.update(id, &buf.content()) {
                                Ok(_) => {
                                    buf.modified = false;
                                    message = Some("Saved!".into());
                                }
                                Err(e) => {
                                    message = Some(format!("Save failed: {e}"));
                                }
                            }
                        } else {
                            // Save locally
                            match std::fs::write(&buf.filename, buf.content()) {
                                Ok(_) => {
                                    buf.modified = false;
                                    message = Some("Saved locally!".into());
                                }
                                Err(e) => {
                                    message = Some(format!("Save failed: {e}"));
                                }
                            }
                        }
                    }

                    // Text input
                    (KeyModifiers::NONE | KeyModifiers::SHIFT, KeyCode::Char(c)) => {
                        buf.insert_char(c);
                    }
                    (_, KeyCode::Enter) => buf.insert_newline(),
                    (_, KeyCode::Backspace) => buf.backspace(),
                    (_, KeyCode::Delete) => buf.delete_char(),
                    (_, KeyCode::Tab) => buf.insert_tab(),

                    // Navigation
                    (_, KeyCode::Left) => buf.move_left(),
                    (_, KeyCode::Right) => buf.move_right(),
                    (_, KeyCode::Up) => buf.move_up(),
                    (_, KeyCode::Down) => buf.move_down(),
                    (_, KeyCode::Home) => buf.move_home(),
                    (_, KeyCode::End) => buf.move_end(),
                    (_, KeyCode::PageUp) => {
                        let h = terminal.size()?.height.saturating_sub(2) as usize;
                        buf.page_up(h);
                    }
                    (_, KeyCode::PageDown) => {
                        let h = terminal.size()?.height.saturating_sub(2) as usize;
                        buf.page_down(h);
                    }

                    _ => {}
                }
            }
        }
    }

    Ok(())
}
