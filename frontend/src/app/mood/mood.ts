import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-mood',
  imports: [],
  templateUrl: './mood.html',
  styleUrl: './mood.css'
})
export class Mood {
  moodMap = ['😞', '😞', '😞', '😐', '😐', '😐', '😐', '😁', '😁', '😁']
  @Input() mood: number = 0;
}
