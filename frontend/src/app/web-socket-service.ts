import { Injectable } from '@angular/core';
import { Socket } from 'ngx-socket-io';
import { RetroTO } from './retro/retro';
import { CookieService } from 'ngx-cookie-service';

@Injectable({
  providedIn: 'root'
})
export class WebSocketService {
  private retroId: string = "";
  participantId:  string = "";

  constructor(
    private socket: Socket,
    private cookieService: CookieService
  ) {
    socket.connect();
    this.socket.fromEvent<string>('connected').subscribe((data) => {
      console.log('connected to retro room')
    });

  }

  join(retroId: string, participantId: string="") {
    this.retroId = retroId;
    this.socket.fromEvent<string>('joined').subscribe((data: string) => {
      console.log("joined as participant", data)
      this.participantId = data;
      this.cookieService.set("retro_"+retroId, this.participantId);
      this.socket.emit("request_data", retroId, this.participantId)
    });
    this.socket.emit("join", retroId, participantId);
  }

  subscribe_retro_updated(acceptRetroData: ((value: string) => void), errorHandler: (()=> void)) {
    this.socket.fromEvent<string>('transmit_retro').subscribe(acceptRetroData);
    this.socket.fromEvent<string>('retro_not_found').subscribe(errorHandler);
    this.socket.fromEvent<string>('retro_updated').subscribe(() => {
      this.socket.emit("get_retro_for", this.retroId, this.participantId);
    });
  }

  thumb_up(topicId: string) {
    this.socket.emit("thumb_up", this.retroId, this.participantId, topicId)
  }

  thumb_down(topicId: string) {
    this.socket.emit("thumb_down", this.retroId, this.participantId, topicId)
  }

  positiv_added(text: string) {
    this.socket.emit("positiv_added", this.retroId, this.participantId, text)
  }

  negativ_added(text: string) {
    this.socket.emit("negativ_added", this.retroId, this.participantId, text)
  }

  todo_added(text: string) {
    this.socket.emit("todo_added", this.retroId, this.participantId, text)
  }

  topic_edited(commentId: string, text: string) {
    this.socket.emit("comment_edited", this.retroId, this.participantId, commentId, text);
  }
  
  delete_topic(topicId: string) {
    this.socket.emit("comment_removed", this.retroId, this.participantId, topicId);
  }

  change_mood(value: number) {
    this.socket.emit("mood_change", this.retroId, this.participantId, value);
  }

  startRetro() {
    this.socket.emit("start_retro", this.retroId, this.participantId);
  }

  comment_added(topicId: string, text: string) {
    this.socket.emit("remark_added", this.retroId, this.participantId, topicId, text);
  }

  comment_edited(topicId: string, commentId: string, text: string) {
    this.socket.emit("remark_edited", this.retroId, this.participantId, topicId, commentId, text);
  }

  comment_deleted(topicId: string, commentId: string) {
    this.socket.emit("remark_removed", this.retroId, this.participantId, topicId, commentId);
  }

  toggle_participant_ready() {
    this.socket.emit("toggle_participant_ready", this.retroId, this.participantId);
  }
}
