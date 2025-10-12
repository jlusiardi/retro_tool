import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Invitationlink } from './invitationlink';

describe('Invitationlink', () => {
  let component: Invitationlink;
  let fixture: ComponentFixture<Invitationlink>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Invitationlink]
    })
    .compileComponents();

    fixture = TestBed.createComponent(Invitationlink);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
