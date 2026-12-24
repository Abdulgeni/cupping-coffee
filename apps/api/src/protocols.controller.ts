import { findProtocol, type Protocol, type ProtocolPage, protocols } from '@addis/protocols';
import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { z } from 'zod';

const PageQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(100).optional(),
});

const keyOf = (protocol: Protocol) => `${protocol.id}@${protocol.version}`;

@Controller('v1/protocols')
export class ProtocolsController {
  @Get()
  list(@Query({ schema: PageQuery }) query: z.infer<typeof PageQuery>): ProtocolPage {
    const sorted = protocols.toSorted((a, b) => (keyOf(a) < keyOf(b) ? -1 : 1));
    const rest = sorted.filter((p) => !query.cursor || keyOf(p) > query.cursor);
    const items = rest.slice(0, query.limit);
    const last = items.at(-1);
    return { items, nextCursor: last && rest.length > items.length ? keyOf(last) : null };
  }

  @Get(':id')
  latest(@Param('id') id: string): Protocol {
    const protocol = findProtocol(id);
    if (!protocol) throw new NotFoundException('This form does not exist');
    return protocol;
  }
}
