import 'package:flutter/material.dart' hide Step;

import '../core/decision.dart';
import '../core/steps.dart';
import '../theme.dart';
import 'decision_card.dart';

/// How far a lot is, as four marks on a line.
class StepMarks extends StatelessWidget {
  const StepMarks(this.progress, {super.key});

  final Progress progress;

  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      for (final step in Step.way)
        Expanded(child: _Mark(step, progress, isLast: step == Step.way.last)),
    ],
  );
}

class _Mark extends StatelessWidget {
  const _Mark(this.step, this.progress, {required this.isLast});

  final Step step;
  final Progress progress;
  final bool isLast;

  @override
  Widget build(BuildContext context) {
    final mark = progress.markOf(step);
    final verdict = step == Step.decide ? progress.verdict : null;
    final color = verdict == null ? Palette.goldDark : inkOf(verdict);
    final name = verdict == null ? step.title : verdictName(verdict);
    final says = switch (mark) {
      StepMark.done => 'done',
      StepMark.next => 'next',
      StepMark.open => 'not yet',
    };
    return Semantics(
      label: '$name: $says',
      excludeSemantics: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 12,
                height: 12,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: mark == StepMark.done ? color : null,
                  border: Border.all(
                    color: mark == StepMark.open ? const Color(0xffc9b295) : color,
                    width: 2,
                  ),
                ),
              ),
              if (!isLast)
                Expanded(
                  child: Container(
                    height: 2,
                    color: mark == StepMark.done ? Palette.gold : Palette.line,
                  ),
                ),
            ],
          ),
          const SizedBox(height: 5),
          Padding(
            padding: const EdgeInsets.only(right: 6),
            child: Text(
              name,
              style: TextStyle(
                fontSize: 13,
                height: 1.2,
                fontWeight: verdict != null || mark == StepMark.next ? FontWeight.w600 : null,
                color: verdict != null
                    ? color
                    : mark == StepMark.next
                    ? Palette.espresso
                    : Palette.muted,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
