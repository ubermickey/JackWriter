use std::path::PathBuf;
use std::process::Command;

use clap::{Parser, Subcommand};
use jackwriter_core::Workspace;

#[derive(Parser)]
#[command(name = "jack", about = "JackWriter — local-first Markdown word processor")]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Initialize a new workspace in the current directory
    Init,
    /// Start the wordd daemon in the background
    Start,
    /// Stop the running wordd daemon
    Stop,
    /// Show daemon status
    Status,
    /// Open a file in the TUI editor
    Tui {
        /// Markdown file to open (created if it doesn't exist)
        file: Option<String>,
    },
    /// Open the web editor in the browser
    Web,
}

fn main() {
    let cli = Cli::parse();
    if let Err(e) = run(cli) {
        eprintln!("Error: {e}");
        std::process::exit(1);
    }
}

fn run(cli: Cli) -> Result<(), Box<dyn std::error::Error>> {
    match cli.command {
        Commands::Init => cmd_init(),
        Commands::Start => cmd_start(),
        Commands::Stop => cmd_stop(),
        Commands::Status => cmd_status(),
        Commands::Tui { file } => cmd_tui(file),
        Commands::Web => cmd_web(),
    }
}

fn cmd_init() -> Result<(), Box<dyn std::error::Error>> {
    let cwd = std::env::current_dir()?;
    Workspace::init(&cwd)?;
    println!("Initialized JackWriter workspace in {}", cwd.display());
    Ok(())
}

fn find_workspace() -> Result<Workspace, Box<dyn std::error::Error>> {
    let cwd = std::env::current_dir()?;
    Ok(Workspace::discover(&cwd)?)
}

/// Find the wordd binary next to the jack binary.
fn wordd_bin() -> PathBuf {
    let mut path = std::env::current_exe().unwrap_or_else(|_| PathBuf::from("wordd"));
    path.set_file_name("wordd");
    path
}

/// Find the TUI binary next to the jack binary.
fn tui_bin() -> PathBuf {
    let mut path = std::env::current_exe().unwrap_or_else(|_| PathBuf::from("jackwriter-tui"));
    path.set_file_name("jackwriter-tui");
    path
}

/// Check if a process is alive.
fn process_alive(pid: u32) -> bool {
    #[cfg(unix)]
    unsafe {
        libc::kill(pid as i32, 0) == 0
    }
    #[cfg(not(unix))]
    {
        let _ = pid;
        false
    }
}

fn ensure_daemon_running() -> Result<(), Box<dyn std::error::Error>> {
    let ws = find_workspace()?;
    let pid_file = ws.pid_file();

    // Check if already running
    if pid_file.exists() {
        if let Ok(pid_str) = std::fs::read_to_string(&pid_file) {
            if let Ok(pid) = pid_str.trim().parse::<u32>() {
                if process_alive(pid) {
                    return Ok(());
                }
            }
        }
        // Stale PID file
        let _ = std::fs::remove_file(&pid_file);
    }

    // Spawn wordd
    let wordd = wordd_bin();
    Command::new(&wordd)
        .current_dir(&ws.root)
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()?;

    // Wait for health check (up to 3 seconds)
    let port = ws.config.daemon.http_port;
    let url = format!("http://{}:{}/api/v1/health", ws.config.daemon.bind_address, port);
    for _ in 0..30 {
        std::thread::sleep(std::time::Duration::from_millis(100));
        if reqwest::blocking::get(&url).map(|r| r.status().is_success()).unwrap_or(false) {
            return Ok(());
        }
    }

    println!("Warning: daemon started but health check timed out");
    Ok(())
}

fn cmd_start() -> Result<(), Box<dyn std::error::Error>> {
    let ws = find_workspace()?;
    let pid_file = ws.pid_file();

    if pid_file.exists() {
        if let Ok(pid_str) = std::fs::read_to_string(&pid_file) {
            if let Ok(pid) = pid_str.trim().parse::<u32>() {
                if process_alive(pid) {
                    println!("wordd already running (PID {pid})");
                    return Ok(());
                }
            }
        }
    }

    let wordd = wordd_bin();
    let child = Command::new(&wordd)
        .current_dir(&ws.root)
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()?;

    let pid = child.id();
    let port = ws.config.daemon.http_port;

    // Wait for ready
    let url = format!("http://{}:{}/api/v1/health", ws.config.daemon.bind_address, port);
    for _ in 0..30 {
        std::thread::sleep(std::time::Duration::from_millis(100));
        if reqwest::blocking::get(&url).map(|r| r.status().is_success()).unwrap_or(false) {
            println!("wordd started (PID {pid}) on port {port}");
            return Ok(());
        }
    }

    println!("wordd started (PID {pid}) — health check timed out");
    Ok(())
}

fn cmd_stop() -> Result<(), Box<dyn std::error::Error>> {
    let ws = find_workspace()?;
    let pid_file = ws.pid_file();

    if !pid_file.exists() {
        println!("wordd is not running");
        return Ok(());
    }

    let pid_str = std::fs::read_to_string(&pid_file)?;
    let pid: i32 = pid_str.trim().parse()?;

    #[cfg(unix)]
    unsafe {
        libc::kill(pid, libc::SIGTERM);
    }

    let _ = std::fs::remove_file(&pid_file);
    println!("wordd stopped (PID {pid})");
    Ok(())
}

fn cmd_status() -> Result<(), Box<dyn std::error::Error>> {
    let ws = find_workspace()?;
    let port = ws.config.daemon.http_port;
    let url = format!("http://{}:{}/api/v1/health", ws.config.daemon.bind_address, port);

    match reqwest::blocking::get(&url) {
        Ok(resp) if resp.status().is_success() => {
            let body: serde_json::Value = resp.json()?;
            println!(
                "wordd running — version {} — uptime {}s",
                body["version"], body["uptime_seconds"]
            );
        }
        _ => println!("wordd is not running"),
    }
    Ok(())
}

fn cmd_tui(file: Option<String>) -> Result<(), Box<dyn std::error::Error>> {
    ensure_daemon_running()?;

    let tui = tui_bin();
    let mut cmd = Command::new(&tui);
    if let Some(f) = file {
        cmd.arg(f);
    }
    let status = cmd.status()?;
    if !status.success() {
        std::process::exit(status.code().unwrap_or(1));
    }
    Ok(())
}

fn cmd_web() -> Result<(), Box<dyn std::error::Error>> {
    ensure_daemon_running()?;

    let ws = find_workspace()?;
    let port = ws.config.daemon.http_port;
    let url = format!("http://{}:{}", ws.config.daemon.bind_address, port);
    println!("Opening {url} ...");

    #[cfg(target_os = "macos")]
    Command::new("open").arg(&url).spawn()?;
    #[cfg(target_os = "linux")]
    Command::new("xdg-open").arg(&url).spawn()?;
    #[cfg(target_os = "windows")]
    Command::new("cmd").args(["/C", "start", &url]).spawn()?;

    Ok(())
}
