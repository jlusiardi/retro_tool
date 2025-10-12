import { Component, HostListener, Input, TemplateRef, ViewChild } from '@angular/core';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { WebSocketService } from '../web-socket-service';
import { RetroTO } from '../retro/retro';

@Component({
  selector: 'app-tools',
  imports: [],
  templateUrl: './tools.html',
  styleUrl: './tools.css'
})
export class Tools {
  @ViewChild('helpPane') helpPane: TemplateRef<any> | undefined;
  @ViewChild('exportPane') exportPane: TemplateRef<any> | undefined;
  @ViewChild('exportData') exportData: TemplateRef<HTMLDivElement> | undefined;
  @Input() retro: RetroTO | undefined;
  moods: Array<number> = [];

  constructor(
    private webSocketService: WebSocketService,
    private modalService: NgbModal
  ) {
  }

  @HostListener('window:keydown.alt.d', ['$event'])
  toggleThemeHotKey(event: Event) {
    event.preventDefault();
    this.toggleTheme();
  }

  toggleTheme() {
    var htmlElement = document.getElementsByTagName("html")[0];
    if (htmlElement.getAttribute("data-bs-theme") == "dark") {
      htmlElement.setAttribute("data-bs-theme", "light");
    } else {
      htmlElement.setAttribute("data-bs-theme", "dark");
    }
  }

  @HostListener('window:keydown.alt.e', ['$event'])
  showExportHotKey(event: Event) {
    event.preventDefault();
    this.showExport();
  }

  showExport() {
    this.moods = [];
    Object.values(this.retro?.moods!).forEach((key) => {
      this.moods.push(key);
    });

    this.modalService.open(this.exportPane, { ariaLabelledBy: 'modal-basic-title' });
  }

  @HostListener('window:keydown.alt.h', ['$event'])
  showHelpHotKey(event: Event) {
    event.preventDefault();
    this.showHelp();
  }

  showHelp() {
    this.modalService.open(this.helpPane, { ariaLabelledBy: 'modal-basic-title' });
  }


  @HostListener('window:keydown.alt.r', ['$event'])
  toggleReadyHotKey(event: Event) {
    event.preventDefault();
    this.toggleReady();
  }

  toggleReady() {
    this.webSocketService.toggle_participant_ready();
  }

  async copy2clipboard() {
    await navigator.clipboard.write([new ClipboardItem({
      ["text/html"]: document.getElementById('exportData')!.innerHTML,
    })]).then(() => console.log("success"))
      .catch(() => console.log("fail"));
  }
}
