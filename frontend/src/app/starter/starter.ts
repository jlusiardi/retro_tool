import { HttpClient } from '@angular/common/http';
import { Component } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { backend_url } from '../app.config';

@Component({
  selector: 'app-starter',
  imports: [ReactiveFormsModule],
  templateUrl: './starter.html',
  styleUrl: './starter.css'
})
export class Starter {
  retroStartForm: FormGroup;

  constructor(private fb: FormBuilder, private httpClient: HttpClient, private router: Router) {
    this.retroStartForm = fb.group({
      title: 'Unsere kleine Retro',
      duration: 10
    });
  }

  start() {
    let title = this.retroStartForm.get("title")!.value
    let duration = this.retroStartForm.get("duration")!.value
    this
      .httpClient.post(backend_url + "/api/retro", { duration: duration * 60, title: title })
      .subscribe({
        next: (data) => {
          this.router.navigate(["/retro", data])
        }
      });
  }
}
