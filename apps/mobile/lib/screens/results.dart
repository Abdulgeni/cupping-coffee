import 'dart:typed_data';

import 'package:cupping_protocols/cupping_protocols.dart' show Flavors;
import 'package:flutter/material.dart';

import '../app.dart';
import '../core/models.dart';
import '../core/roast.dart';
import '../core/words.dart';
import '../theme.dart';
import '../widgets/bowl.dart';
import '../widgets/brand.dart';
import '../widgets/controls.dart';
import '../widgets/photo_header.dart';
import '../widgets/share_pdf.dart';
import '../widgets/taste_shape.dart';
import '../core/tables.dart';

const _numbers = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

String _notes(CoffeeResult coffee, Flavors flavors) =>
    [for (final id in coffee.notes.take(Flavors.maxNotes)) flavors.find(id)?.name ?? id].join(', ');

typedef LoadReport = Future<({Uint8List? pdf, String? problem})> Function(String coffeeId);

class ResultsView extends StatelessWidget {
  const ResultsView(
    this.results, {
    super.key,
    required this.table,
    required this.onReport,
    this.onLot,
    this.onLeaveOut,
    this.onShare,
  });

  final Results results;

  /// Only for the host: leaves a cupper out, or counts them again.
  final LeaveOutAction? onLeaveOut;

  /// The coffees as they stood on the table, with their roasts.
  final List<Coffee> table;
  final LoadReport onReport;

  /// Opens a lot. Null for people who do not see the lots.
  final void Function(String lotId)? onLot;

  /// Opens the link for a buyer. Null for people who may not send one.
  final void Function(String coffeeId, String name)? onShare;

  @override
  Widget build(BuildContext context) {
    final coffees = results.coffees;
    final notBlind = [
      for (final cupper in results.cuppers)
        if (!cupper.isBlind && cupper.leftOut == null) cupper.name,
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (coffees.first.average != null) _Winner(coffees.first, coffees.length),
        Padding(
          padding: const EdgeInsets.fromLTRB(gap, 36, gap, 40),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Semantics(header: true, child: Text('Every coffee', style: title(26))),
              const SizedBox(height: 6),
              Text(
                results.kind == TableKind.open
                    ? 'Everybody knew the names at this table, so its scores do not count for a '
                          'lot or for the panel agreement.'
                    : 'The big number is the average of the blind cuppers.',
                style: quiet,
              ),
              const SizedBox(height: 16),
              for (final coffee in coffees)
                _Row(
                  coffee,
                  results.cuppers,
                  onTable: table.where((one) => one.id == coffee.id).firstOrNull,
                  onReport: onReport,
                  onLot: onLot,
                  onShare: onShare,
                ),
              if (notBlind.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: Text(
                    '${notBlind.join(', ')} set this table and knew the names, so that score is '
                    'shown but not counted.',
                    style: quiet,
                  ),
                ),
              for (final cupper in results.cuppers)
                if (cupper.leftOut case (:final reason, :final by)?)
                  Padding(
                    padding: const EdgeInsets.only(top: 16),
                    child: Notice(
                      '${cupper.name} is left out by $by: $reason. '
                      'These scores are in italics and count nowhere.',
                    ),
                  ),
              if (results.corrections.isNotEmpty) _Corrections(results),
              if (onLeaveOut case final leaveOut?) _WhoCounts(results, onLeaveOut: leaveOut),
            ],
          ),
        ),
      ],
    );
  }
}

/// After the reveal the host can still leave a cupper out, for everybody to read.
class _WhoCounts extends StatelessWidget {
  const _WhoCounts(this.results, {required this.onLeaveOut});

  final Results results;
  final LeaveOutAction onLeaveOut;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      const SizedBox(height: 44),
      Semantics(header: true, child: Text('Who counts', style: title(26))),
      const SizedBox(height: 6),
      const Text(
        'Leave a cupper out when their scores should not make the averages, for example while '
        'they train. Everybody sees who did it and why.',
        style: quiet,
      ),
      const SizedBox(height: 12),
      for (final cupper in results.cuppers)
        Container(
          padding: const EdgeInsets.symmetric(vertical: 6),
          decoration: const BoxDecoration(
            border: Border(top: BorderSide(color: Palette.line)),
          ),
          child: Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 16,
            children: [
              Wrap(
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 8,
                children: [
                  Text(cupper.name, style: bold),
                  if (cupper.isGuest) const GuestMark(),
                  Text(
                    cupper.leftOut != null
                        ? 'Left out'
                        : cupper.isBlind
                        ? 'Counts'
                        : 'Knew the names',
                    style: quiet,
                  ),
                ],
              ),
              LinkButton(
                cupper.leftOut == null ? 'Leave out' : 'Count again',
                onPressed: () => onLeaveOut(cupper.id, cupper.name, isOut: cupper.leftOut != null),
              ),
            ],
          ),
        ),
    ],
  );
}

/// The record of every sheet that was changed after its lock.
class _Corrections extends StatelessWidget {
  const _Corrections(this.results);

  final Results results;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      const SizedBox(height: 44),
      Semantics(header: true, child: Text('Corrected after locking', style: title(26))),
      const SizedBox(height: 6),
      const Text('These sheets were opened again before the names were known.', style: quiet),
      const SizedBox(height: 16),
      for (final change in results.corrections)
        MergeSemantics(
          child: Container(
            padding: const EdgeInsets.symmetric(vertical: 14),
            decoration: const BoxDecoration(
              border: Border(top: BorderSide(color: Palette.line)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  '${results.cuppers.firstWhere((c) => c.id == change.cupperId).name}, '
                  '${results.coffees.firstWhere((c) => c.id == change.coffeeId).code}',
                  style: bold,
                ),
                Text(switch (change.after) {
                  null =>
                    '${change.before.toStringAsFixed(2)} before, and not locked again, '
                        'so it does not count',
                  final after =>
                    '${change.before.toStringAsFixed(2)} before, '
                        '${after.toStringAsFixed(2)} after',
                }),
                Text(
                  '\u201c${change.reason}\u201d'
                  '${change.openedBy == null ? '' : ' Opened by ${change.openedBy}.'}',
                  style: quiet,
                ),
              ],
            ),
          ),
        ),
    ],
  );
}

class _Winner extends StatelessWidget {
  const _Winner(this.coffee, this.howMany);

  final CoffeeResult coffee;
  final int howMany;

  @override
  Widget build(BuildContext context) {
    const light = TextStyle(fontSize: 18, color: Palette.onDark);
    final notes = _notes(coffee, AppScope.of(context).flavors);
    return ColoredBox(
      color: Palette.espresso,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          AspectRatio(
            aspectRatio: 1.1,
            child: LayoutBuilder(
              builder: (context, box) => Stack(
                fit: StackFit.expand,
                children: [
                  const Photo('podium', focus: Alignment(0, 0.2)),
                  Align(
                    alignment: const Alignment(0.08, -0.06),
                    child: Logo(size: box.maxWidth * 0.27),
                  ),
                ],
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(gap, 24, gap, 40),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'First of ${howMany < _numbers.length ? _numbers[howMany] : howMany}',
                  style: light,
                ),
                const SizedBox(height: 8),
                Text(coffee.identity.name, style: title(36, color: Colors.white)),
                const SizedBox(height: 8),
                Text(describeCoffee(coffee.identity), style: light),
                const SizedBox(height: 20),
                FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(
                    coffee.average!.toStringAsFixed(2),
                    style: number(66, color: Palette.chosen),
                  ),
                ),
                if (notes.isNotEmpty) ...[const SizedBox(height: 12), Text(notes, style: light)],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Row extends StatelessWidget {
  const _Row(
    this.coffee,
    this.cuppers, {
    required this.onTable,
    required this.onReport,
    required this.onLot,
    required this.onShare,
  });

  final CoffeeResult coffee;
  final Coffee? onTable;
  final LoadReport onReport;
  final void Function(String coffeeId, String name)? onShare;
  final void Function(String lotId)? onLot;
  final List<ResultCupper> cuppers;

  @override
  Widget build(BuildContext context) {
    final flavors = AppScope.of(context).flavors;
    final notes = _notes(coffee, flavors);
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 20),
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: Palette.line)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Bowl(
                code: coffee.code,
                colors: flavors.colorsOf(coffee.notes.take(Flavors.maxNotes)),
                size: 64,
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(coffee.identity.name, style: title(25)),
                    const SizedBox(height: 4),
                    Text('Code ${coffee.code}. ${describeCoffee(coffee.identity)}', style: quiet),
                    if (notes.isNotEmpty) Text(notes, style: quiet),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 110),
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(coffee.average?.toStringAsFixed(2) ?? '\u2013', style: number(28)),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Wrap(
            spacing: 24,
            runSpacing: 8,
            children: [
              for (final cupper in cuppers)
                MergeSemantics(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(cupper.name, style: quiet.copyWith(fontSize: 14)),
                      Text(
                        coffee.scores[cupper.id]?.toStringAsFixed(2) ?? 'Not locked',
                        style: cupper.isBlind ? bold : const TextStyle(fontStyle: FontStyle.italic),
                      ),
                    ],
                  ),
                ),
            ],
          ),
          if (coffee.described case final described?) TasteShape(described),
          if (onTable case (:final roast?, :final pouredAt, id: _, code: _, identity: _)?)
            _Sample(roast, pouredAt),
          Wrap(
            spacing: 24,
            children: [
              if (coffee.average != null)
                SharePdf(
                  'Share the PDF report',
                  busy: 'Drawing the report\u2026',
                  name: pdfName(coffee.identity.name, 'cupping report'),
                  load: () => onReport(coffee.id),
                ),
              if (coffee.average != null)
                if (onShare case final share?)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: LinkButton(
                      'Link for a buyer',
                      onPressed: () => share(coffee.id, coffee.identity.name),
                    ),
                  ),
              if ((onLot, coffee.identity.lotId) case (final open?, final lotId?))
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: LinkButton('See this lot', onPressed: () => open(lotId)),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

/// How the sample was roasted. Anything outside the standard is said openly.
class _Sample extends StatelessWidget {
  const _Sample(this.sample, this.pouredAt);

  final SampleRoast sample;
  final DateTime? pouredAt;

  @override
  Widget build(BuildContext context) {
    final outside = sample.sayDeviations(pouredAt);
    final facts = [
      'Sample roasted on ${dateOf(sample.roastedAt)}',
      if (pouredAt case final time?)
        '${plural(restHours(sample.roastedAt, time), 'hour')} before the cupping',
      if (sample.roast.color case final color?) 'color ${short(color)}',
    ];
    return Padding(
      padding: const EdgeInsets.only(top: 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('${facts.join(', ')}.', style: quiet),
          if (outside.isNotEmpty) Text(outside, style: const TextStyle(color: Palette.defect)),
        ],
      ),
    );
  }
}
