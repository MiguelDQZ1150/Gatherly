import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import type { GatherlyProfile } from '../../auth.service';
import { UI } from '../../shared/ui';
import {DeviceNotificationsService} from '../../device-notifications.service';

@Component({
  selector: 'app-porter-home',
  standalone: true,
  imports: [...UI],
  templateUrl: './porter-home.component.html',
})
export class PorterHomeComponent {
  readonly deviceNotifications=inject(DeviceNotificationsService);
  @Input({ required: true }) profile!: GatherlyProfile;
  @Output() signedOut = new EventEmitter<void>();
  @Output() communityRequested = new EventEmitter<void>();
  @Output() visitsRequested = new EventEmitter<void>();
  @Output() correspondenceRequested = new EventEmitter<void>();
  @Output() historyRequested = new EventEmitter<void>();
  @Output() profileRequested = new EventEmitter<void>();

  get firstName(): string {
    return this.profile.name.split(/\s+/)[0] || 'Portero';
  }
}
