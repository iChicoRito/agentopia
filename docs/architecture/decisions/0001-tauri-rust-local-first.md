# 0001. Tauri 2 desktop app with a Rust backend, local-first, Windows first

- Status: accepted
- Date: 2026-11-24

## Context

The spec asks for a standalone desktop app that monitors coding agents on the user's own computer. It rules out a separate Node.js backend, cloud services, extra AI API subscriptions and an MCP server for basic monitoring. The user works on Windows 11 with Orca, Windows Terminal and PowerShell.

## Decision

Build with Tauri 2: a Rust backend for monitoring, events and state, and a React + TypeScript UI (Vite, Zustand, Tailwind; PixiJS for the office in milestone 3). Store data in a local SQLite file. Target Windows 11 first (named pipes, `%APPDATA%` paths); macOS and Linux are out of scope for now. Node.js is needed to build the UI, never to run the app.

## Consequences

- One small native binary; the monitor runs in Rust even while the window is hidden.
- No network: all data stays on the computer.
- Windows-only paths and APIs appear in the code (process signatures, config dirs); a later macOS/Linux port must revisit them.
