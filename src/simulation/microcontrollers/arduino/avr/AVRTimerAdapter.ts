import {
  AVRTimer,
  timer0Config,
  timer1Config,
  timer2Config,
  type CPU,
} from 'avr8js';

/**
 * Instantiates ATmega328P hardware timers (Timer0, Timer1, Timer2)
 * powering millis()/delay()/micros() and hardware PWM on D3, D5, D6, D9, D10, D11.
 */
export class AVRTimerAdapter {
  readonly timer0: AVRTimer;
  readonly timer1: AVRTimer;
  readonly timer2: AVRTimer;

  constructor(cpu: CPU) {
    this.timer0 = new AVRTimer(cpu, timer0Config);
    this.timer1 = new AVRTimer(cpu, timer1Config);
    this.timer2 = new AVRTimer(cpu, timer2Config);
  }

  reset(): void {
    this.timer0.reset();
    this.timer1.reset();
    this.timer2.reset();
  }
}
