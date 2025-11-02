import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'text2html'
})
export class Text2htmlPipe implements PipeTransform {

  transform(value: string|null, ...args: unknown[]): unknown {
    return value?.replace(/\n/g, "<br />")
        .replace(/__(.+?)__/g, "<u>$1</u>")
        .replace(/_(.+?)_/g, "<i>$1</i>")
        .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
        .replace(/```(.+?)```/g, "<code>$1</code>")
        .replace(/`(.+?)`/g, "<code>$1</code>");
  }

}
