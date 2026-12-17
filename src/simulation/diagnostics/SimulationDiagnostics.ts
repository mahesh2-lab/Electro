export type LogLevel = 'info' | 'warn' | 'error';

export interface RuntimeLogEntry {
  id: string;
  timestamp: string;
  partId?: string;
  level: LogLevel;
  source: 'compiler' | 'avr' | 'mcu' | 'bridge' | 'scheduler';
  message: string;
}

const MAX_LOG_ENTRIES = 200;

export class RuntimeLogger {
  private entries: RuntimeLogEntry[] = [];

  log(
    level: LogLevel,
    source: RuntimeLogEntry['source'],
    message: string,
    partId?: string
  ): RuntimeLogEntry {
    const entry: RuntimeLogEntry = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      partId,
      level,
      source,
      message,
    };
    this.entries = [...this.entries.slice(-(MAX_LOG_ENTRIES - 1)), entry];
    return entry;
  }

  getEntries(): readonly RuntimeLogEntry[] {
    return this.entries;
  }

  clear(): void {
    this.entries = [];
  }
}
