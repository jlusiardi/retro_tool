import { Component, inject, Input, Renderer2, TemplateRef } from '@angular/core';
import { Comment, CommentTO } from "../comment/comment";
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { WebSocketService } from '../web-socket-service';
import { Text2htmlPipe } from '../text2html-pipe';

export class TopicTO {
  extId: string | null = null;
  mine: boolean = false;
  text: string | null = null;
  comments: Array<CommentTO> = [];
  up: number = 0;
  down: number = 0;
  own_vote: string = "";

  constructor(id: string, text: string, comments: Array<CommentTO> = []) {
    this.extId = id;
    this.text = text;
    this.comments = comments;
  }
}

@Component({
  selector: 'app-topic',
  imports: [Comment, CommonModule, ReactiveFormsModule, Text2htmlPipe],
  templateUrl: './topic.html',
  styleUrl: './topic.css'
})
export class Topic {
  private modalService = inject(NgbModal);
  @Input() topic: TopicTO | null = null;
  topicEditForm: FormGroup;
  commentAddForm: FormGroup;
  participantId: string;

  constructor(
    private webSocketService: WebSocketService,
    private fb: FormBuilder,
    private renderer: Renderer2
  ) {
    this.topicEditForm = fb.group({
      topicEditTextArea: 'initial',
    });
    this.commentAddForm = fb.group({
      commentAddTextArea: "",
    })
    this.participantId = this.webSocketService.participantId;
  }

  thumbUp() {
    this.webSocketService.thumb_up(this.topic?.extId!);
  }

  thumbDown() {
    this.webSocketService.thumb_down(this.topic?.extId!);
  }

  addComment(content: TemplateRef<any>) {
    this.modalService.open(content, { ariaLabelledBy: 'modal-basic-title', size: "xl" }).result.then(
      (_result) => {
        const v = this.commentAddForm.get("commentAddTextArea")!.value;
        this.webSocketService.comment_added(this.topic!.extId!, v!);
      },
      (_reason) => {
        this.commentAddForm.get("commentAddTextArea")!.setValue("")
      }
    );
    this.renderer.selectRootElement('#inputFormAddComment').focus();
  }

  edit(content: TemplateRef<any>) {
    this.topicEditForm.setValue({ "topicEditTextArea": this.topic?.text });
    this.modalService.open(content, { ariaLabelledBy: 'modal-basic-title', size: "xl" }).result.then(
      (_result) => {
        const v = this.topicEditForm.get("topicEditTextArea")!.value;
        this.webSocketService.topic_edited(this.topic!.extId!, v!)
      }
    );
    this.renderer.selectRootElement('#inputFormEditTopic').focus();
  }

  delete() {
    this.webSocketService.delete_topic(this.topic!.extId!);
  }
}
