import { Component, HostListener, inject, OnInit, Renderer2, TemplateRef, ViewChild } from '@angular/core';
import { Topic, TopicTO } from '../topic/topic';
import { WebSocketService } from '../web-socket-service';
import { ActivatedRoute, Router } from '@angular/router';
import { NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { CookieService } from 'ngx-cookie-service';
import { Invitationlink } from '../invitationlink/invitationlink';
import { Tools } from '../tools/tools';
import { Clock } from '../clock/clock';
import { Mood } from '../mood/mood';
import { DecimalPipe, KeyValuePipe } from '@angular/common';

export class RetroTO {
  extId: string = "";
  duration: number = 0;
  title: string = "";
  good: Array<TopicTO> = [];
  bad: Array<TopicTO> = [];
  todo: Array<TopicTO> = [];
  started: boolean = false;
  moods: Map<string, number> = new Map();
  participants_ready: number = 0;
  participants: number = 0;
  canStart: boolean = false;
  remainingTime: number = 0;
  average_mood: number | undefined;
  own_readiness: boolean = false;
  own_mood: number | undefined;
}

@Component({
  selector: 'app-retro',
  imports: [Topic, ReactiveFormsModule, Invitationlink, Tools, Clock, Mood, KeyValuePipe, DecimalPipe],
  templateUrl: './retro.html',
  styleUrl: './retro.css'
})
export class Retro implements OnInit {
  addForm: FormGroup;
  moodForm: FormGroup;
  @ViewChild('addGoodPane') addGoodPane: TemplateRef<any> | undefined;
  @ViewChild('errorPane') errorPane: TemplateRef<any> | undefined;
  @ViewChild('addBadPane') addBadPane: TemplateRef<any> | undefined;
  @ViewChild('addTodoPane') addTodoPane: TemplateRef<any> | undefined;
  retro: RetroTO = new RetroTO;
  private router = inject(Router);

  constructor(
    private webSocketService: WebSocketService,
    private route: ActivatedRoute,
    private modalService: NgbModal,
    private fb: FormBuilder,
    private cookieService: CookieService,
    private renderer: Renderer2
  ) {
    this.addForm = fb.group({
      topicEditTextArea: ""
    });
    this.moodForm = fb.group({
      moodRange: 5
    });
    webSocketService.subscribe_retro_updated((data: string) => {
      this.retro = JSON.parse(data)
    }, () => {
      this.modalService.open(this.errorPane, { ariaLabelledBy: 'modal-basic-title', size: "xl" })
    });
  }

  ngOnInit(): void {
    this.route.params.subscribe(params => {
      let retroId = params['extId'];
      if (!this.cookieService.check("retro_" + retroId)) {
        this.webSocketService.join(retroId);
      } else {
        let participantId = this.cookieService.get("retro_" + retroId)
        this.webSocketService.join(retroId, participantId);
      }
    });
  }

  @HostListener('window:keydown.alt.g', ['$event'])
  addGoodHotKey(event: Event) {
    event.preventDefault();
    this.addGood();
  }

  addGood() {
    this.modalService.open(this.addGoodPane, { ariaLabelledBy: 'modal-basic-title', size: "xl" }).result.then(
      (_result) => {
        const v = this.addForm.get("topicEditTextArea")!.value;
        this.addForm.get("topicEditTextArea")!.setValue("")
        this.webSocketService.positiv_added(v);
      },
      (_reason) => {
        this.addForm.get("topicEditTextArea")!.setValue("")
      }
    );
    this.renderer.selectRootElement('#inputFormGood').focus();
  }

  @HostListener('window:keydown.alt.s', ['$event'])
  addBadHotKey(event: Event) {
    event.preventDefault();
    this.addBad();
  }

  addBad() {
    this.modalService.open(this.addBadPane, { ariaLabelledBy: 'modal-basic-title', size: "xl" }).result.then(
      (_result) => {
        const v = this.addForm.get("topicEditTextArea")!.value;
        this.addForm.get("topicEditTextArea")!.setValue("")
        this.webSocketService.negativ_added(v);
      },
      (_reason) => {
        this.addForm.get("topicEditTextArea")!.setValue("")
      }
    );
    this.renderer.selectRootElement('#inputFormBad').focus();
  }

  @HostListener('window:keydown.alt.t', ['$event'])
  addTodoHotKey(event: Event) {
    event.preventDefault();
    this.addTodo();
  }

  addTodo() {
    this.modalService.open(this.addTodoPane, { ariaLabelledBy: 'modal-basic-title', size: "xl" }).result.then(
      (_result) => {
        const v = this.addForm.get("topicEditTextArea")!.value;
        this.addForm.get("topicEditTextArea")!.setValue("")
        this.webSocketService.todo_added(v);
      },
      (_reason) => {
        this.addForm.get("topicEditTextArea")!.setValue("")
      }
    );
    this.renderer.selectRootElement('#inputFormTodo').focus();
  }

  moodChange() {
    this.retro!.own_mood = this.moodForm.get("moodRange")!.value
    if (this.retro?.own_mood) {
      this.webSocketService.change_mood(this.retro?.own_mood);
    }
  }

  updateMood(dir: number) {
    this.retro!.own_mood! = Math.max(Math.min(this.retro!.own_mood! + dir, 10), 1);
    this.moodForm.get("moodRange")!.setValue(this.retro!.own_mood!);
    if (this.retro?.own_mood) {
      this.webSocketService.change_mood(this.retro?.own_mood);
    }
  }

  toStart(modal:NgbModalRef) {
    this.router.navigate(['/']);
    modal.dismiss('Cross click')
  }
}
