import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { WebSocketService } from '../web-socket-service';

@Component({
  selector: 'app-clock',
  imports: [],
  templateUrl: './clock.html',
  styleUrl: './clock.css'
})
export class Clock implements OnInit, OnDestroy {
  @Input() canStart: boolean = false;
  @Input() started: boolean = false;
  @Input() remainingTime: number = 0;
  remainingTimeText: string = "";
  id = 0;

  constructor(private webSocketService: WebSocketService) {
  }

  ngOnInit() {
    this.timer();
    this.id = setInterval(() => {
      this.timer();
    }, 1000);
  }

  ngOnDestroy(): void {
    if (this.id) {
      clearInterval(this.id);
    }
  }

  timer() {
    if (this.started) {
      this.remainingTime--;
    }
    this.remainingTime = Math.max(0, this.remainingTime);
    this.update_time_text();
  }

  update_time_text() {
    var minuteString = Math.floor(this.remainingTime / 60).toString();
    if (minuteString.length == 1) {
      minuteString = "0" + minuteString;
    }
    var secondsString = (this.remainingTime % 60).toString();
    if (secondsString.length == 1) {
      secondsString = "0" + secondsString;
    }
    this.remainingTimeText = minuteString + ":" + secondsString;
  }
  
  startRetro() {
    this.started = true;
    this.webSocketService.startRetro();
  }
}
