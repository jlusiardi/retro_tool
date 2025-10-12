import { Component } from '@angular/core';

@Component({
  selector: 'app-invitationlink',
  imports: [],
  templateUrl: './invitationlink.html',
  styleUrl: './invitationlink.css'
})
export class Invitationlink {
  link: string = window.location.href;

  async copy2clipboard() {
        await navigator.clipboard.write([new ClipboardItem({
      ["text/html"]: this.link,
    })]).then(() => console.log("success"))
      .catch(() => console.log("fail"));

  }
}
