import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'dml-header-logo',
  imports: [RouterLink],
  template: `
    <div class="logo-group flex items-center gap-1">
      @if (href()) {
        <a class="flex items-center cursor-pointer logo-container" [href]="href()">
          @for (part of wordParts(); track $index) {
            <div class="logo-word">
              <span class="logo-letter-bold">{{ part.first }}</span>
              <span class="logo-letter-fade">{{ part.rest }}</span>
            </div>
          }
        </a>
      } @else {
        <a class="flex items-center cursor-pointer logo-container" [routerLink]="routerLink()">
          @for (part of wordParts(); track $index) {
            <div class="logo-word">
              <span class="logo-letter-bold">{{ part.first }}</span>
              <span class="logo-letter-fade">{{ part.rest }}</span>
            </div>
          }
        </a>
      }

      @if (sectionWordPart(); as sectionPart) {
        <a
          class="flex items-center cursor-pointer logo-container logo-section-link"
          [routerLink]="sectionRouterLink() ?? routerLink()"
          [attr.data-flip-id]="sectionFlipId()">
          <div class="logo-word">
            <span class="logo-letter-bold">{{ sectionPart.first }}</span>
            <span class="logo-letter-fade">{{ sectionPart.rest }}</span>
          </div>
        </a>
      }
    </div>
  `,
  styles: `
    .logo-group {
      display: flex;
      align-items: center;
      gap: 0.25rem;
    }

    .logo-section-link {
      transform-origin: top left;
      will-change: transform;
    }

    @media (max-width: 767px) {
      .logo-group {
        gap: 0;
      }
    }
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeaderLogo {
  readonly words = input<string[]>([]);
  readonly routerLink = input<string>('/');
  readonly href = input<string | undefined>(undefined);
  readonly sectionWord = input<string | null>(null);
  readonly sectionRouterLink = input<string | null>(null);
  readonly sectionFlipId = input<string | null>(null);

  protected readonly wordParts = computed(() =>
    this.words()
      .filter((word) => word.length > 0)
      .map((word) => ({
        first: word.charAt(0),
        rest: word.slice(1),
      })),
  );

  protected readonly sectionWordPart = computed(() => {
    const word = this.sectionWord()?.trim();
    if (!word) {
      return null;
    }
    return {
      first: word.charAt(0),
      rest: word.slice(1),
    };
  });
}
