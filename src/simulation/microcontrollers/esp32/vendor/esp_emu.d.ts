export class WasmEmulator {
  constructor(chip: string);
  free(): void;
  load_default_rom(): void;
  load_firmware(data: Uint8Array): void;
  set_wifi_config(ssid: string, password: string): void;
  net_set_relay(url: string): void;
  net_relay_state(): unknown;
  cosim_attach(quantumUs: number): void;
  cosim_has_consumer(): boolean;
  cosim_awaiting_device(): boolean;
  cosim_links(json: string): void;
  cosim_push_inbound(peer: string, data: Uint8Array): void;
  cosim_service(): void;
  cosim_take_outbound(): Uint8Array;
  cosim_unplug(peer: string): void;
  run_until(cycles: number): string;
  cycles(): number;
  emulated_us(): number;
  pc(): number;
  gpio_set_input(pin: number, high: boolean): void;
  gpio_state(): Uint32Array;
  uart_input(data: Uint8Array): void;
  needs_restart(): boolean;
  restart(): void;
  faulted(): boolean;
  fault_report(): string;
}

declare function init(input?: RequestInfo | URL): Promise<WebAssembly.Exports>;
export default init;
