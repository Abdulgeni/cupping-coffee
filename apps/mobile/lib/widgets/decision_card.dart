import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../core/decision.dart';
import '../theme.dart';

Color inkOf(String verdict) => switch (verdict) {
  'approved' => Palette.greenInk,
  'rejected' => Palette.defect,
  _ => Palette.goldInk,
};

/// The verdict, like the ink on a coffee bag.
class Stamp extends StatelessWidget {
  const Stamp(this.verdict, {super.key});

  final String verdict;

  @override
  Widget build(BuildContext context) {
    final ink = inkOf(verdict);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Transform.rotate(
        angle: -4 * math.pi / 180,
        child: Container(
          padding: const EdgeInsets.all(4),
          decoration: BoxDecoration(
            border: Border.all(color: ink, width: 3),
            borderRadius: BorderRadius.circular(10),
          ),
          child: Container(
            padding: const EdgeInsets.fromLTRB(16, 7, 16, 8),
            decoration: BoxDecoration(
              border: Border.all(color: ink),
              borderRadius: BorderRadius.circular(5),
            ),
            child: Text(verdictName(verdict), style: title(32, color: ink)),
          ),
        ),
      ),
    );
  }
}

/// A decision with its reason, and what came in after it.
class DecisionCard extends StatelessWidget {
  const DecisionCard(this.decision, {super.key, required this.newer, required this.note});

  final Decision decision;

  /// The facts that are newer than the decision.
  final List<String> newer;

  /// Who decided and when, or that it still waits on this phone.
  final String note;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(20),
    decoration: BoxDecoration(color: Palette.crema, borderRadius: BorderRadius.circular(12)),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        FittedBox(fit: BoxFit.scaleDown, child: Stamp(decision.verdict)),
        const SizedBox(height: 12),
        Text(decision.reason, style: const TextStyle(fontSize: 18, height: 1.4)),
        const SizedBox(height: 10),
        Text(note, style: quiet),
        Text(decision.facts.inWords, style: quiet),
        if (newer.isNotEmpty) ...[
          const SizedBox(height: 14),
          const Divider(height: 1, color: Palette.line),
          const SizedBox(height: 14),
          Text(
            'New since this decision: ${newer.map((fact) => factNames[fact]).join(', ')}.',
            style: bold.copyWith(color: Palette.defect),
          ),
        ],
      ],
    ),
  );
}

/// What the lab knows about a lot.
class FactPanel extends StatelessWidget {
  const FactPanel(this.facts, {super.key});

  final Facts facts;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 4),
    decoration: BoxDecoration(color: Palette.espresso, borderRadius: BorderRadius.circular(12)),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final (index, cell) in facts.cells.indexed) ...[
          if (index > 0) const Divider(height: 1, color: Color(0x29ffffff)),
          MergeSemantics(
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(factNames[cell.fact]!, style: const TextStyle(color: Palette.onDark)),
                  Text(
                    cell.value,
                    style: TextStyle(
                      fontSize: 32,
                      height: 1.25,
                      fontWeight: cell.isKnown ? FontWeight.w600 : FontWeight.w400,
                      color: cell.isBad
                          ? const Color(0xffffb3a6)
                          : cell.isKnown
                          ? Palette.goldLight
                          : Colors.white,
                    ),
                  ),
                  Text(cell.note, style: const TextStyle(color: Palette.onDark)),
                ],
              ),
            ),
          ),
        ],
      ],
    ),
  );
}
