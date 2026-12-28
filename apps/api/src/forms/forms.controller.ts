import {
  FormFieldsSchema,
  type Member,
  type NewForm,
  NewFormSchema,
  type OwnForm,
} from '@addis/contracts';
import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { CurrentMember, Roles } from '../auth/guard.js';
import { FormsService } from './forms.service.js';

const Change = FormFieldsSchema.extend({ version: z.int().positive() });

/** The lab's own scoring forms. Everybody scores with them, and admins make them. */
@Controller('v1/forms')
@Roles('admin')
export class FormsController {
  constructor(@Inject(FormsService) private readonly forms: FormsService) {}

  @Get()
  async list(): Promise<{ forms: OwnForm[] }> {
    return { forms: await this.forms.own() };
  }

  @Post()
  make(@CurrentMember() member: Member, @Body({ schema: NewFormSchema }) input: NewForm) {
    return this.forms.make(input, member);
  }

  @Put(':id')
  change(
    @CurrentMember() member: Member,
    @Param('id') id: string,
    @Body({ schema: Change }) input: z.infer<typeof Change>,
  ) {
    return this.forms.change(id, input, member);
  }

  @Delete(':id')
  @HttpCode(204)
  retire(@Param('id') id: string) {
    return this.forms.retire(id);
  }
}
