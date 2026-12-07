import type { AbstractControl } from '@angular/forms';
import type { ApiError } from '@sequeless/core-api';

/**
 * Puts the message of each violation on the form control named by its property, so the field shows it.
 * A violation without a property, or naming no control, is left for the problem banner.
 */
export function applyViolations(form: AbstractControl, error: ApiError): void {
  for (const violation of error.violations) {
    if (violation.property !== null) {
      form.get(violation.property)?.setErrors({ server: violation.message });
    }
  }
}
