import {
  Component,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  inject,
} from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';

import {
  AddressType,
  CustomerAddress,
  CustomerAddressInput,
} from '../../models/address.model';

@Component({
  selector: 'app-address-form',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './address-form.html',
})
export class AddressFormComponent implements OnChanges {
  private readonly formBuilder = inject(FormBuilder);

  @Input() address: CustomerAddress | null = null;
  @Input() saving = false;
  @Input() formError = '';
  @Output() readonly submitted = new EventEmitter<CustomerAddressInput>();
  @Output() readonly cancelled = new EventEmitter<void>();

  readonly form = this.formBuilder.nonNullable.group({
    full_name: [
      '',
      [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.maxLength(100),
      ],
    ],
    phone: [
      '',
      [
        Validators.required,
        Validators.pattern(/^[0-9]{10,15}$/),
      ],
    ],
    address_type: this.formBuilder.nonNullable.control<AddressType>(
      'home',
      Validators.required
    ),
    address_line: [
      '',
      [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.maxLength(255),
      ],
    ],
    landmark: ['', [Validators.maxLength(150)]],
    city: [
      '',
      [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.maxLength(100),
      ],
    ],
    state: [
      '',
      [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.maxLength(100),
      ],
    ],
    postal_code: [
      '',
      [Validators.required, Validators.pattern(/^[0-9]{6}$/)],
    ],
    is_default: [false],
  });

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['address']) {
      this.form.reset({
        full_name: this.address?.full_name ?? '',
        phone: this.address?.phone ?? '',
        address_type: this.address?.address_type ?? 'home',
        address_line: this.address?.address_line ?? '',
        landmark: this.address?.landmark ?? '',
        city: this.address?.city ?? '',
        state: this.address?.state ?? '',
        postal_code: this.address?.postal_code ?? '',
        is_default: this.address
          ? this.isDefault(this.address)
          : false,
      });
    }
  }

  submit(): void {
    if (this.form.invalid || this.saving) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();

    this.submitted.emit({
      ...value,
      full_name: value.full_name.trim(),
      phone: value.phone.trim(),
      address_line: value.address_line.trim(),
      landmark: value.landmark.trim(),
      city: value.city.trim(),
      state: value.state.trim(),
      postal_code: value.postal_code.trim(),
    });
  }

  private isDefault(address: CustomerAddress): boolean {
    return address.is_default === true || Number(address.is_default) === 1;
  }
}
