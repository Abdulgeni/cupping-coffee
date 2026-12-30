import 'package:flutter/material.dart';

import '../core/models.dart';
import '../core/words.dart';
import '../theme.dart';
import '../core/tables.dart';
import 'panel.dart';

/// The name of a part of a screen, with something to press at its end.
class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {super.key, this.end});

  final String text;
  final Widget? end;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 10),
    child: Row(
      children: [
        Expanded(
          child: Semantics(header: true, child: Text(text, style: title(26))),
        ),
        ?end,
      ],
    ),
  );
}

/// One line of a list that opens something.
class LineRow extends StatelessWidget {
  const LineRow({
    super.key,
    required this.title,
    this.text,
    this.icon,
    this.below,
    required this.onTap,
  });

  final String title;
  final String? text;
  final IconData? icon;
  final Widget? below;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    child: TapCard(
      onTap: onTap,
      child: Container(
        constraints: const BoxConstraints(minHeight: 68),
        padding: const EdgeInsets.all(14),
        child: Row(
          children: [
            if (icon case final icon?) ...[
              CircleAvatar(
                radius: 21,
                backgroundColor: Palette.espresso,
                child: Icon(icon, size: 21, color: Palette.goldLight),
              ),
              const SizedBox(width: 14),
            ],
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: bold.copyWith(fontSize: 17)),
                  if (text case final text?) Text(text, style: quiet),
                  ?below,
                ],
              ),
            ),
            const SizedBox(width: 8),
            const Icon(Icons.chevron_right_rounded, color: Palette.goldDark),
          ],
        ),
      ),
    ),
  );
}

/// One table in a list.
class SessionRow extends StatelessWidget {
  const SessionRow(this.session, {super.key, required this.onTap});

  final SessionSummary session;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => LineRow(
    title: session.name,
    text: [
      session.heldAt == null ? dayOf(session.createdAt) : plannedFor(session.heldAt!),
      plural(session.coffees, 'coffee'),
      ?session.category?.toLowerCase(),
      if (session.kind != TableKind.blind) '${session.kind.title.toLowerCase()} table',
    ].join(', '),
    onTap: onTap,
    below: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 4),
        Text(stateOf(session), style: session.isRevealed ? quiet : bold),
        if (!session.isRevealed) ...[
          const SizedBox(height: 8),
          ExcludeSemantics(
            child: LinearProgressIndicator(
              value: session.expected == 0 ? 0 : session.locked / session.expected,
              minHeight: 6,
              borderRadius: BorderRadius.circular(3),
              color: Palette.goldDark,
              backgroundColor: const Color(0xffecdcc4),
            ),
          ),
        ],
      ],
    ),
  );
}

/// Choices in one track, and the chosen one is a dark tile. It slides when there are more than fit.
class ChipLine extends StatelessWidget {
  const ChipLine({super.key, required this.chips});

  final List<({String name, int? count, bool isChosen, VoidCallback onTap})> chips;

  @override
  Widget build(BuildContext context) => Align(
    alignment: Alignment.centerLeft,
    child: Container(
      decoration: BoxDecoration(
        color: Palette.porcelain,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: Palette.line),
      ),
      clipBehavior: Clip.antiAlias,
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.all(4),
        child: Row(children: [for (final chip in chips) _chip(chip)]),
      ),
    ),
  );

  Widget _chip(({String name, int? count, bool isChosen, VoidCallback onTap}) chip) {
    final (:name, :count, :isChosen, :onTap) = chip;
    return Semantics(
      button: true,
      selected: isChosen,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(13),
        child: Container(
          constraints: const BoxConstraints(minHeight: 46),
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: isChosen ? Palette.espresso : null,
            borderRadius: BorderRadius.circular(13),
          ),
          child: Text.rich(
            TextSpan(
              children: [
                TextSpan(text: name),
                if (count != null)
                  TextSpan(
                    text: ' $count',
                    style: TextStyle(color: isChosen ? Palette.gold : Palette.goldInk),
                  ),
              ],
            ),
            style: bold.copyWith(color: isChosen ? Colors.white : Palette.muted),
          ),
        ),
      ),
    );
  }
}
