import type { Protocol, ProtocolPage } from '@addis/protocols';
import { Controller, Get, Inject, NotFoundException, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { FormsService } from './forms/forms.service.js';

const PageQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(100).optional(),
});

const keyOf = (protocol: Protocol) => `${protocol.id}@${protocol.version}`;

@Controller('v1/protocols')
export class ProtocolsController {
  constructor(@Inject(FormsService) private readonly forms: FormsService) {}

  @Get()
  async list(
    @Query({ schema: PageQuery }) query: z.infer<typeof PageQuery>,
  ): Promise<ProtocolPage> {
    const sorted = (await this.forms.book())
      .usable()
      .toSorted((a, b) => (keyOf(a) < keyOf(b) ? -1 : 1));
    const rest = sorted.filter((p) => !query.cursor || keyOf(p) > query.cursor);
    const items = rest.slice(0, query.limit);
    const last = items.at(-1);
    return { items, nextCursor: last && rest.length > items.length ? keyOf(last) : null };
  }

  @Get(':id')
  async latest(@Param('id') id: string): Promise<Protocol> {
    const protocol = (await this.forms.book()).find(id);
    if (!protocol) throw new NotFoundException('This form does not exist');
    return protocol;
  }
}
