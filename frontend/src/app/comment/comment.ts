import { Component, inject, Input, Renderer2, TemplateRef } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { WebSocketService } from '../web-socket-service';
import { Text2htmlPipe } from '../text2html-pipe';

export class CommentTO {
  extId: string | null = null;
  text: string | null = null;
  constructor(id: string, text: string) {
    this.extId = id;
    this.text = text;
  }
}

@Component({
  selector: 'app-comment',
  standalone: true,
  imports: [ReactiveFormsModule, Text2htmlPipe],
  templateUrl: './comment.html',
  styleUrl: './comment.css'
})
export class Comment {
  private modalService = inject(NgbModal);
  commentEditForm: FormGroup;
  @Input() comment: CommentTO | null = null;
  @Input() topicId: string = "";

  constructor(
    private webSocketService: WebSocketService,
    private fb: FormBuilder,
    private renderer: Renderer2
  ) {
    this.commentEditForm = fb.group({
      commentEditTextArea: 'initial',
    });
  }

  deleteComment() {
    this.webSocketService.comment_deleted(this.topicId, this.comment?.extId!);
  }

  editComment(content: TemplateRef<any>) {
    this.commentEditForm.setValue({ "commentEditTextArea": this.comment?.text });
    this.modalService.open(content, { ariaLabelledBy: 'modal-basic-title', size: "xl" }).result.then(
      (_result) => {
        const v = this.commentEditForm.get("commentEditTextArea")!.value;
        this.webSocketService.comment_edited(this.topicId, this.comment?.extId!, v!);
      }
    );
    this.renderer.selectRootElement('#inputFormEditComment').focus();
  }

}
