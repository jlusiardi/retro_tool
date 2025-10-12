import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Retro, RetroTO } from './retro/retro';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  // protected readonly title = signal('retrotool_angular');
  // retro: RetroTO | null = null;
}
