import 'package:cupping_protocols/cupping_protocols.dart' show Flavors;
import 'package:flutter/material.dart' hide Step;

import '../app.dart';
import '../core/api.dart';
import '../core/decision.dart';
import '../core/decisions.dart';
import '../core/ecx.dart';
import '../core/ecx_sheets.dart';
import '../core/gradings.dart';
import '../core/green.dart';
import '../core/lab.dart';
import '../core/loader.dart';
import '../core/lot.dart';
import '../core/lots.dart';
import '../core/roast.dart';
import '../core/roasts.dart';
import '../core/steps.dart';
import '../core/words.dart';
import '../theme.dart';
import '../widgets/bowl.dart';
import '../widgets/controls.dart';
import '../widgets/decision_card.dart';
import '../widgets/ecx_card.dart';
import '../widgets/freshness.dart';
import '../widgets/green_result.dart';
import '../widgets/panel.dart';
import '../widgets/photo_header.dart';
import '../widgets/sample_card.dart';
import '../widgets/share_pdf.dart';
import 'decide.dart';
import 'ecx.dart';
import 'grade.dart';
import 'lot_form.dart';
import 'new_session.dart';
import 'roast.dart';
import 'session.dart';
import '../core/tables.dart';

/// The parts of a lot, in the order in which the lab works.
enum LotPart {
  overview('Overview'),
  green('Green beans'),
  roast('Sample roasts'),
  cup('Cuppings'),
  ecx('ECX grade'),
  decision('Decision');

  const LotPart(this.words);

  final String words;
}

/// One lot, with its way through the lab across the top.
class LotScreen extends StatefulWidget {
  const LotScreen({
    super.key,
    required this.lab,
    required this.lotId,
    this.part = LotPart.overview,
  });

  /// The part to start with.
  final LotPart part;

  final Lab lab;
  final String lotId;

  @override
  State<LotScreen> createState() => _LotScreenState();
}

class _LotScreenState extends State<LotScreen> {
  late final Loader<LotDetail> _loader = _lots.detail(widget.lotId);
  late LotPart _part = widget.part;
  bool _isMoving = false;
  String? _problem;

  Lots get _lots => widget.lab.lots;
  Gradings get _gradings => widget.lab.gradings;
  EcxSheets get _ecx => widget.lab.ecx;
  Decisions get _decisions => widget.lab.decisions;
  Roasts get _roasts => widget.lab.roasts;
  bool get _isWaiting => _lots.isWaiting(widget.lotId);

  @override
  void initState() {
    super.initState();
    _load();
    _lots.addListener(_follow);
  }

  @override
  void dispose() {
    _lots.removeListener(_follow);
    super.dispose();
  }

  bool _wasWaiting = false;

  /// As soon as the server has the lot, its own version is shown.
  void _follow() {
    if (_wasWaiting && !_isWaiting) _loader.load();
    _wasWaiting = _isWaiting;
  }

  Future<void> _load() async {
    _wasWaiting = _isWaiting;
    if (_isWaiting) return _lots.send();
    if (_gradings.hasWaiting) await _gradings.send();
    if (_ecx.hasWaiting) await _ecx.send();
    if (_decisions.hasWaiting) await _decisions.send();
    if (_roasts.hasWaiting) await _roasts.send();
    await _loader.load();
  }

  /// Comes back to the part of the lot that the screen is about.
  Future<void> _show(Widget screen, [LotPart? part]) async {
    await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => screen));
    if (!mounted) return;
    if (part != null) setState(() => _part = part);
    await _load();
  }

  Future<void> _move(Lot lot) async {
    setState(() {
      _isMoving = true;
      _problem = null;
    });
    final problem = await _lots.move(lot.id, isAway: !lot.isAway);
    if (!mounted) return;
    setState(() {
      _isMoving = false;
      _problem = problem;
    });
  }

  Future<void> _discard() async {
    final isDone = await confirm(
      context,
      question: 'Throw this lot away?',
      details: 'It is only on this phone. This cannot be undone.',
      action: 'Throw it away',
      run: () async {
        _gradings.discardFor(widget.lotId);
        _decisions.discardFor(widget.lotId);
        _ecx.discardFor(widget.lotId);
        _roasts.discardFor(widget.lotId);
        _lots.discard(widget.lotId);
        return null;
      },
    );
    if (isDone && mounted) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: RefreshIndicator(
      onRefresh: _load,
      child: ListenableBuilder(
        listenable: Listenable.merge([_loader, _lots, _gradings, _ecx, _decisions, _roasts]),
        builder: (context, _) {
          final detail = _loader.value;
          // The words on this phone are the newest ones until the server has them.
          final lot = _isWaiting || detail == null ? _lots.find(widget.lotId) : detail.lot;
          return ListView(
            padding: EdgeInsets.zero,
            physics: const AlwaysScrollableScrollPhysics(),
            children: [
              PhotoHeader(
                photo: 'lots',
                focus: const Alignment(0, 0.3),
                title: lot?.name ?? (_loader.isMissing ? 'Not here' : 'Loading\u2026'),
                lead: lot?.about,
                leading: const HeaderBack(),
              ),
              SafeArea(
                top: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(gap, 8, gap, 40),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: lot == null ? _nothing() : _all(lot, detail),
                  ),
                ),
              ),
            ],
          );
        },
      ),
    ),
  );

  void _grade(Lot lot, [Green? from]) =>
      _show(GradeScreen(lab: widget.lab, lot: lot, from: from), LotPart.green);

  /// What waits on this phone, and what the server has. Newest first.
  List<Grading> _allGradings(Lot lot, LotDetail? detail) {
    final waiting = _gradings.waitingFor(lot.id);
    return [
      ...waiting,
      if (!_isWaiting)
        for (final grading in detail?.gradings ?? const <Grading>[])
          if (!waiting.any((one) => one.id == grading.id)) grading,
    ];
  }

  List<Widget> _green(Lot lot, LotDetail? detail) {
    final waiting = _gradings.waitingFor(lot.id);
    final known = _isWaiting ? const <Grading>[] : detail?.gradings;
    final all = _allGradings(lot, detail);
    final newest = all.firstOrNull;
    return [
      Semantics(header: true, child: Text('Green beans', style: title(26))),
      const SizedBox(height: 12),
      for (final grading in waiting)
        if (_gradings.refusalOf(grading.id) case final refusal?) ...[
          Notice(
            'The server did not take a grading. $refusal',
            isProblem: true,
            action: 'Throw it away',
            onAction: () => _gradings.discard(grading.id),
          ),
          const SizedBox(height: 16),
        ],
      if (newest == null) ...[
        if (known == null && _loader.failure == null)
          const Skeleton()
        else if (known == null)
          const Notice('Older gradings are not on your phone yet. They need internet once.')
        else
          const Text(
            'Count the defects in $sampleGrams g before you roast a sample. '
            'It takes about ten minutes, and works without internet.',
            style: quiet,
          ),
        const SizedBox(height: 16),
        OutlineButton('Grade the green beans', onPressed: () => _grade(lot)),
      ] else ...[
        _Newest(newest),
        const SizedBox(height: 10),
        Text(
          waiting.any((grading) => grading.id == newest.id)
              ? 'This grading is on your phone, and goes to the server when there is internet.'
              : newest.whoAndWhen,
          style: quiet,
        ),
        Wrap(
          spacing: 28,
          children: [
            LinkButton('Grade again', onPressed: () => _grade(lot)),
            LinkButton('Correct it', onPressed: () => _grade(lot, newest.green)),
          ],
        ),
        for (final old in all.skip(1))
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(
              '${old.whoAndWhen} ${old.green.verdict}: ${old.green.category1} of category 1, '
              '${old.green.category2} of category 2.',
              style: quiet,
            ),
          ),
      ],
    ];
  }

  void _roast(Lot lot, [SampleRoast? known]) =>
      _show(RoastScreen(lab: widget.lab, lot: lot, known: known), LotPart.roast);

  List<Widget> _samples(Lot lot) {
    final all = _roasts.allFor(lot.id);
    final newest = all?.firstOrNull;
    final now = DateTime.now();
    return [
      Semantics(header: true, child: Text('Sample roasts', style: title(26))),
      const SizedBox(height: 12),
      for (final sample in all ?? const <SampleRoast>[])
        if (_roasts.refusalOf(sample.id) case final refusal?) ...[
          Notice(
            'The server did not take a roast. $refusal',
            isProblem: true,
            action: 'Throw it away',
            onAction: () => _roasts.discard(sample.id),
          ),
          const SizedBox(height: 16),
        ],
      if (newest == null) ...[
        if (all == null && _loader.failure == null)
          const Skeleton()
        else if (all == null)
          const Notice('Older roasts are not on your phone yet. They need internet once.')
        else
          const Text(
            'Roast a sample the day before the table. It has to rest 8 to 24 hours.',
            style: quiet,
          ),
        const SizedBox(height: 16),
        OutlineButton('Roast a sample', onPressed: () => _roast(lot)),
      ] else ...[
        SampleCard(newest),
        const SizedBox(height: 18),
        if (newest.roast.color case final color?)
          RoastColorScale(color)
        else
          Align(
            alignment: Alignment.centerLeft,
            child: LinkButton('Add the color', onPressed: () => _roast(lot, newest)),
          ),
        const SizedBox(height: 12),
        for (final (name, value) in newest.roast.facts) _Fact(name, value),
        if (newest.roast.remarks.isNotEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 10),
            child: Text(newest.roast.remarks),
          ),
        const SizedBox(height: 10),
        Text(
          [
            '${newest.sayRoasted(now)}'
                '${newest.roastedBy == null ? '' : ', by ${newest.roastedBy}'}.',
            if (_roasts.isWaiting(lot.id, newest.id))
              'This is on your phone, and goes to the server when there is internet.',
          ].join(' '),
          style: quiet,
        ),
        Wrap(
          spacing: 28,
          children: [
            LinkButton('Roast again', onPressed: () => _roast(lot)),
            LinkButton('Change it', onPressed: () => _roast(lot, newest)),
          ],
        ),
        for (final old in all!.skip(1))
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(
              '${old.sayRoasted(now)}'
              '${old.roast.color == null ? '' : ', color ${short(old.roast.color!)}'}.',
              style: quiet,
            ),
          ),
      ],
    ];
  }

  List<EcxGrading> _allSheets(Lot lot, LotDetail? detail) {
    final waiting = _ecx.waitingFor(lot.id);
    return [
      ...waiting,
      if (!_isWaiting)
        for (final grading in detail?.ecx ?? const <EcxGrading>[])
          if (!waiting.any((one) => one.id == grading.id)) grading,
    ];
  }

  /// The decisions, newest first. One that the server refused does not stand.
  List<Decision> _standing(Lot lot, LotDetail? detail) {
    final waiting = _decisions.waitingFor(lot.id);
    return [
      ...waiting,
      if (!_isWaiting)
        for (final decision in detail?.decisions ?? const <Decision>[])
          if (!waiting.any((one) => one.id == decision.id)) decision,
    ].where((one) => _decisions.refusalOf(one.id) == null).toList();
  }

  ({Basis basis, Facts facts}) _weigh(Lot lot, LotDetail? detail) => weigh(
    gradings: _allGradings(lot, detail),
    ecx: _allSheets(lot, detail),
    cuppings: _isWaiting ? const [] : detail?.cuppings ?? const [],
  );

  void _decide(Lot lot, LotDetail? detail) {
    final (:basis, :facts) = _weigh(lot, detail);
    _show(DecideScreen(lab: widget.lab, lot: lot, basis: basis, facts: facts), LotPart.decision);
  }

  List<Widget> _decision(Lot lot, LotDetail? detail) {
    final waiting = _decisions.waitingFor(lot.id);
    final isLoaded = _isWaiting || detail != null;
    final standing = _standing(lot, detail);
    final newest = standing.firstOrNull;
    final basis = _weigh(lot, detail).basis;
    void decide() => _decide(lot, detail);
    final mayDecide = widget.lab.member.isAdmin && isLoaded;
    return [
      Semantics(header: true, child: Text('Decision', style: title(26))),
      const SizedBox(height: 12),
      for (final decision in waiting)
        if (_decisions.refusalOf(decision.id) case final refusal?) ...[
          Notice(
            'The server did not take a decision (${verdictName(decision.verdict).toLowerCase()}). '
            '$refusal',
            isProblem: true,
            action: 'Throw it away',
            onAction: () => _decisions.discard(decision.id),
          ),
          const SizedBox(height: 16),
        ],
      if (newest == null) ...[
        if (!isLoaded && _loader.failure == null)
          const Skeleton()
        else if (!isLoaded)
          const Notice('The decisions are not on your phone yet. They need internet once.')
        else
          Text(
            mayDecide
                ? 'Nobody decided about this lot yet.'
                : 'Nobody decided about this lot yet. An admin does that.',
            style: quiet,
          ),
        if (mayDecide) ...[
          const SizedBox(height: 16),
          OutlineButton('Decide about this lot', onPressed: decide),
        ],
      ] else ...[
        DecisionCard(
          newest,
          newer: isLoaded ? newerThan(newest.basis, basis) : const [],
          note: waiting.any((one) => one.id == newest.id)
              ? 'This decision is on your phone, and goes to the server when there is internet.'
              : newest.whoAndWhen,
        ),
        if (mayDecide)
          Align(
            alignment: Alignment.centerLeft,
            child: LinkButton('Decide again', onPressed: decide),
          ),
        for (final old in standing.skip(1))
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(
              '${old.whoAndWhen} ${verdictName(old.verdict)}: ${old.reason} '
              '${old.facts.inWords}',
              style: quiet,
            ),
          ),
      ],
    ];
  }

  List<Widget> _ecxGrade(Lot lot, LotDetail? detail) {
    final waiting = _ecx.waitingFor(lot.id);
    final known = _isWaiting ? const <EcxGrading>[] : detail?.ecx;
    final all = _allSheets(lot, detail);
    final newest = all.firstOrNull;
    void open([EcxGrading? from]) => _show(
      EcxScreen(
        lab: widget.lab,
        lot: lot,
        from: from,
        green: _allGradings(lot, detail).firstOrNull,
      ),
      LotPart.ecx,
    );
    return [
      Semantics(header: true, child: Text('ECX grade', style: title(26))),
      const SizedBox(height: 12),
      for (final grading in waiting)
        if (_ecx.refusalOf(grading.id) case final refusal?) ...[
          Notice(
            'The server did not take an ECX sheet. $refusal',
            isProblem: true,
            action: 'Throw it away',
            onAction: () => _ecx.discard(grading.id),
          ),
          const SizedBox(height: 16),
        ],
      if (newest == null) ...[
        if (known == null && _loader.failure == null)
          const Skeleton()
        else if (known == null)
          const Notice('Older sheets are not on your phone yet. They need internet once.')
        else
          const Text(
            'See which export grade this lot would get. The raw beans give 40 points and the '
            'cup gives 60.',
            style: quiet,
          ),
        const SizedBox(height: 16),
        OutlineButton('Work out the ECX grade', onPressed: open),
      ] else ...[
        EcxCard(newest.sheet),
        const SizedBox(height: 14),
        if (newest.sheet.grade == null) ...[
          GoldButton('Complete the sheet', onPressed: () => open(newest)),
          const SizedBox(height: 14),
        ],
        _EcxPoints(newest.sheet, declared: lot.grade),
        const SizedBox(height: 10),
        Text(
          waiting.any((grading) => grading.id == newest.id)
              ? 'This sheet is on your phone, and goes to the server when there is internet.'
              : newest.whoAndWhen,
          style: quiet,
        ),
        const Text(
          'Calculated here, from the ECX table of September 2015. It is not an official grade.',
          style: quiet,
        ),
        Wrap(
          spacing: 28,
          children: [
            LinkButton('Work it out again', onPressed: open),
            if (newest.sheet.grade != null)
              LinkButton('Correct the sheet', onPressed: () => open(newest)),
          ],
        ),
        for (final old in all.skip(1))
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(
              '${old.whoAndWhen} ${old.sheet.title}: raw ${old.sheet.raw}, cup ${old.sheet.cup}.',
              style: quiet,
            ),
          ),
      ],
    ];
  }

  List<Widget> _nothing() => [
    if (_loader.failure case final failure?)
      Notice(
        failure == 404
            ? 'This lot does not exist any more.'
            : 'This lot is not on your phone yet. ${problem(failure)}',
        isProblem: true,
        action: 'Try again',
        onAction: _load,
      )
    else ...const [Skeleton(height: 220), Skeleton()],
  ];

  /// How far this lot is, together with what waits on this phone.
  Progress _progress(Lot lot, LotDetail? detail) => Progress(
    isGraded: _allGradings(lot, detail).any((one) => _gradings.refusalOf(one.id) == null),
    isRoasted: (_roasts.allFor(lot.id) ?? const []).any((one) => _roasts.refusalOf(one.id) == null),
    isCupped: !_isWaiting && (detail?.cuppings.any((one) => one.average != null) ?? false),
    verdict: _standing(lot, detail).firstOrNull?.verdict,
  );

  /// What each part says in two words, and whether it is done.
  (String, StepMark)? _saysOf(LotPart part, Lot lot, LotDetail? detail, Progress progress) {
    final grading = _allGradings(lot, detail).firstOrNull;
    final roast = _roasts.newestFor(lot.id)?.roast;
    final average = detail?.cuppings.map((one) => one.average).nonNulls.firstOrNull;
    final sheet = _allSheets(lot, detail).firstOrNull?.sheet;
    final grade = sheet?.grade;
    return switch (part) {
      LotPart.overview => null,
      LotPart.green => (
        grading == null
            ? 'Not graded yet'
            : grading.green.reasons.isEmpty
            ? 'Within the limits'
            : 'Over the limits',
        progress.markOf(Step.grade),
      ),
      LotPart.roast => (
        roast == null
            ? 'Not roasted yet'
            : roast.color == null
            ? 'Color not measured'
            : 'Color ${short(roast.color!)}',
        progress.markOf(Step.roast),
      ),
      LotPart.cup => (
        average == null || _isWaiting ? 'Not cupped yet' : average.toStringAsFixed(2),
        progress.markOf(Step.cup),
      ),
      LotPart.ecx => (
        sheet == null
            ? 'Not worked out'
            : grade == null
            ? 'Not complete'
            : gradeName(grade),
        grade == null ? StepMark.open : StepMark.done,
      ),
      LotPart.decision => (
        progress.verdict == null ? 'Not decided' : verdictName(progress.verdict!),
        progress.markOf(Step.decide),
      ),
    };
  }

  List<Widget> _all(Lot lot, LotDetail? detail) {
    final progress = _progress(lot, detail);
    return [
      if (_lots.refusalOf(lot.id) case final refusal?) ...[
        Notice(
          'The server did not take this lot. $refusal',
          isProblem: true,
          action: 'Throw it away',
          onAction: _discard,
        ),
        const SizedBox(height: 16),
      ] else if (_isWaiting) ...[
        Notice(
          'This lot is kept on your phone, and goes to the server when there is internet.',
          action: 'Send now',
          onAction: _load,
        ),
        const SizedBox(height: 16),
      ] else
        Freshness(loader: _loader, onRetry: _load),
      _Parts(
        chosen: _part,
        onChoose: (part) => setState(() => _part = part),
        saysOf: (part) => _saysOf(part, lot, detail, progress),
      ),
      const SizedBox(height: 18),
      if (_part == LotPart.overview)
        ..._overview(lot, detail, progress)
      else
        _sheet(switch (_part) {
          LotPart.green => _green(lot, detail),
          LotPart.roast => _samples(lot),
          LotPart.cup => _cuppings(lot, detail),
          LotPart.ecx => _ecxGrade(lot, detail),
          _ => _decision(lot, detail),
        }),
    ];
  }

  Widget _sheet(List<Widget> children) => Panel(
    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children),
  );

  List<Widget> _overview(Lot lot, LotDetail? detail, Progress progress) {
    final cuppings = _isWaiting ? const <LotCupping>[] : detail?.cuppings;
    final scored = cuppings?.where((cupping) => cupping.average != null).firstOrNull;
    final isLoaded = _isWaiting || detail != null;
    return [
      if (lot.isAway) ...[
        const Notice('This lot is put away, so it is not offered for new tables.'),
        const SizedBox(height: 24),
      ] else if (isLoaded && progress.step != Step.done) ...[
        _nextStep(lot, detail, progress.step),
        const SizedBox(height: 28),
      ],
      Panel(
        isDark: true,
        padding: const EdgeInsets.fromLTRB(18, 26, 18, 22),
        child: _Score(lot, scored, isLoading: cuppings == null && _loader.failure == null),
      ),
      if (progress.verdict case final verdict?) ...[
        const SizedBox(height: 16),
        Panel(
          child: Center(child: FittedBox(child: Stamp(verdict))),
        ),
      ],
      const SizedBox(height: 16),
      if (_problem case final problem?) ...[
        Notice(problem, isProblem: true),
        const SizedBox(height: 16),
      ],
      _sheet([
        Semantics(header: true, child: Text('About this lot', style: title(26))),
        const SizedBox(height: 12),
        for (final (name, value) in lot.facts) _Fact(name, value),
        const SizedBox(height: 8),
        Wrap(
          spacing: 28,
          children: [
            LinkButton(
              'Change the details',
              onPressed: () => _show(LotFormScreen(lab: widget.lab, lot: lot)),
            ),
            if (!_isWaiting)
              LinkButton(
                lot.isAway ? 'Bring it back' : 'Put it away',
                onPressed: _isMoving ? null : () => _move(lot),
              ),
            if (!_isWaiting)
              SharePdf(
                'Share labels for the bags',
                busy: 'Drawing the labels\u2026',
                name: pdfName(lot.name, 'labels'),
                load: () => widget.lab.labels(lot.id),
              ),
          ],
        ),
      ]),
    ];
  }

  /// The one thing that this lot waits for.
  Widget _nextStep(Lot lot, LotDetail? detail, Step step) {
    final isForAdmin = step == Step.decide && !widget.lab.member.isAdmin;
    return Container(
      padding: const EdgeInsets.fromLTRB(20, 20, 20, 20),
      decoration: const BoxDecoration(color: Palette.roast, borderRadius: panelCorners),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Semantics(
            header: true,
            child: Text(
              isForAdmin ? 'An admin decides next' : step.todo,
              style: title(24, color: Colors.white),
            ),
          ),
          const SizedBox(height: 6),
          Text(switch (step) {
            Step.grade => 'Count the defects in $sampleGrams g before anybody roasts a sample.',
            Step.roast =>
              'Roast it the day before the table, because it has to rest 8 to 24 hours.',
            Step.cup => 'Put it on a table under a code, so nobody knows which coffee it is.',
            Step.decide || Step.done => 'The blind score is there. Say what happens with this lot.',
          }, style: const TextStyle(color: Palette.onDark)),
          if (!isForAdmin) ...[
            const SizedBox(height: 16),
            GoldButton('Start', onPressed: () => _start(lot, detail, step)),
          ],
        ],
      ),
    );
  }

  void _start(Lot lot, LotDetail? detail, Step step) => switch (step) {
    Step.grade => _grade(lot),
    Step.roast => _roast(lot),
    Step.cup => _cup(lot),
    Step.decide || Step.done => _decide(lot, detail),
  };

  void _cup(Lot lot) => _show(NewSessionScreen(lab: widget.lab, lot: lot));

  List<Widget> _cuppings(Lot lot, LotDetail? detail) {
    final cuppings = _isWaiting ? const <LotCupping>[] : detail?.cuppings;
    return [
      Semantics(header: true, child: Text('Every cupping', style: title(26))),
      const SizedBox(height: 12),
      if (cuppings == null)
        if (_loader.failure == null)
          const Skeleton()
        else
          const Notice('The history is not on your phone yet. It needs internet once.')
      else if (cuppings.isEmpty)
        const Text('Tables appear here after their reveal.', style: quiet)
      else
        for (final cupping in cuppings)
          _Cupping(
            cupping,
            onTap: switch (cupping.sessionId) {
              final id? => () => _show(SessionScreen(lab: widget.lab, sessionId: id)),
              null => null,
            },
          ),
      if (!lot.isAway) ...[
        const SizedBox(height: 20),
        OutlineButton('Cup this lot', onPressed: () => _cup(lot)),
      ],
    ];
  }
}

/// The parts of a lot as stations. All of them are in sight, so none has to be searched for.
class _Parts extends StatelessWidget {
  const _Parts({required this.chosen, required this.onChoose, required this.saysOf});

  final LotPart chosen;
  final ValueChanged<LotPart> onChoose;
  final (String, StepMark)? Function(LotPart) saysOf;

  @override
  Widget build(BuildContext context) => Panel(
    padding: const EdgeInsets.all(6),
    child: LayoutBuilder(
      builder: (context, box) {
        // Large text needs wider tiles.
        final columns = MediaQuery.textScalerOf(context).scale(1) > 1.3 ? 2 : 3;
        final width = (box.maxWidth - (columns - 1) * 4) / columns;
        return Column(
          children: [
            for (var start = 0; start < LotPart.values.length; start += columns)
              Padding(
                padding: EdgeInsets.only(top: start == 0 ? 0 : 4),
                child: IntrinsicHeight(
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      for (final (index, part)
                          in LotPart.values.skip(start).take(columns).indexed) ...[
                        if (index > 0) const SizedBox(width: 4),
                        SizedBox(
                          width: width,
                          child: _Part(
                            part,
                            says: saysOf(part),
                            isChosen: part == chosen,
                            onTap: () => onChoose(part),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
          ],
        );
      },
    ),
  );
}

class _Part extends StatelessWidget {
  const _Part(this.part, {required this.says, required this.isChosen, required this.onTap});

  final LotPart part;
  final (String, StepMark)? says;
  final bool isChosen;
  final VoidCallback onTap;

  static const _icons = {
    LotPart.overview: Icons.grid_view_rounded,
    LotPart.green: Icons.eco_outlined,
    LotPart.roast: Icons.local_fire_department_outlined,
    LotPart.cup: Icons.coffee_outlined,
    LotPart.ecx: Icons.workspace_premium_outlined,
    LotPart.decision: Icons.approval_outlined,
  };

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    selected: isChosen,
    child: Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          constraints: const BoxConstraints(minHeight: 104),
          padding: const EdgeInsets.fromLTRB(4, 10, 4, 8),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            gradient: isChosen
                ? const LinearGradient(
                    colors: [Palette.bark, Palette.espresso],
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                  )
                : null,
          ),
          child: Column(
            children: [
              _medallion(),
              const SizedBox(height: 7),
              Text(
                part.words,
                textAlign: TextAlign.center,
                style: bold.copyWith(fontSize: 14, color: isChosen ? Colors.white : null),
              ),
              if (says case (final words, _))
                Text(
                  words,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 12.5,
                    height: 1.25,
                    color: isChosen ? Palette.goldLight : Palette.muted,
                  ),
                ),
            ],
          ),
        ),
      ),
    ),
  );

  /// A round sign: gold when chosen, checked when done, ringed when it is the next step.
  Widget _medallion() {
    final mark = says?.$2;
    final isDone = mark == StepMark.done;
    final isNext = mark == StepMark.next;
    return SizedBox(
      width: 48,
      height: 46,
      child: Stack(
        alignment: Alignment.center,
        children: [
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: isChosen
                  ? Palette.gold
                  : isDone
                  ? Palette.crema
                  : null,
              border: isChosen
                  ? null
                  : Border.all(
                      color: isNext
                          ? Palette.goldDark
                          : isDone
                          ? Palette.gold
                          : const Color(0xffd3bb9a),
                      width: isNext ? 2.5 : 1.5,
                    ),
            ),
            child: Icon(
              _icons[part],
              size: 22,
              color: isChosen
                  ? Palette.espresso
                  : isDone || isNext
                  ? Palette.goldInk
                  : Palette.muted,
            ),
          ),
          if (isDone)
            const Positioned(
              right: 0,
              bottom: 0,
              child: Icon(Icons.check_circle, size: 18, color: Palette.goldDark),
            ),
        ],
      ),
    );
  }
}

class _Newest extends StatelessWidget {
  const _Newest(this.grading);

  final Grading grading;

  @override
  Widget build(BuildContext context) {
    final green = grading.green;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            color: Palette.espresso,
            borderRadius: BorderRadius.circular(12),
          ),
          child: GreenResult(green, words: green.verdict),
        ),
        const SizedBox(height: 10),
        const Text('Full defects in $sampleGrams g', style: quiet),
        for (final note in green.notes)
          Padding(padding: const EdgeInsets.only(top: 10), child: Text(note)),
        if (green.beans.isNotEmpty) ...[
          const SizedBox(height: 16),
          Wrap(
            spacing: 22,
            runSpacing: 8,
            children: [
              for (final defect in defects)
                if (green.beans[defect.id] case final beans?)
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      DefectPicture(defect.id, size: 42),
                      const SizedBox(width: 6),
                      Flexible(
                        child: Text.rich(
                          TextSpan(
                            children: [
                              TextSpan(text: '$beans ', style: bold),
                              TextSpan(text: defect.name),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
            ],
          ),
        ],
        const SizedBox(height: 16),
        for (final (name, value) in green.facts) _Fact(name, value),
        for (final (:screen, :share) in green.sieve)
          if (share > 0) _Sieve(screenName(screen), share),
      ],
    );
  }
}

class _Sieve extends StatelessWidget {
  const _Sieve(this.name, this.share);

  final String name;
  final double share;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          Expanded(flex: 3, child: Text(name)),
          Expanded(
            flex: 5,
            child: Align(
              alignment: Alignment.centerLeft,
              child: FractionallySizedBox(
                widthFactor: share,
                child: Container(
                  height: 10,
                  decoration: BoxDecoration(
                    color: Palette.gold,
                    borderRadius: BorderRadius.circular(5),
                  ),
                ),
              ),
            ),
          ),
          Expanded(
            flex: 2,
            child: Text('${(share * 100).round()}%', style: bold, textAlign: TextAlign.end),
          ),
        ],
      ),
    ),
  );
}

String _notesOf(BuildContext context, List<String> notes) {
  final flavors = AppScope.of(context).flavors;
  return [for (final id in notes.take(Flavors.maxNotes)) flavors.find(id)?.name ?? id].join(', ');
}

class _Score extends StatelessWidget {
  const _Score(this.lot, this.latest, {required this.isLoading});

  final Lot lot;
  final LotCupping? latest;
  final bool isLoading;

  @override
  Widget build(BuildContext context) {
    final latest = this.latest;
    final notes = latest?.notes ?? const <String>[];
    return Column(
      children: [
        Bowl(
          code: lot.bowlCode,
          colors: AppScope.of(context).flavors.colorsOf(notes.take(Flavors.maxNotes)),
          size: 150,
        ),
        const SizedBox(height: 24),
        if (latest == null)
          Text(
            isLoading ? 'Loading\u2026' : 'Not cupped yet',
            style: title(30, color: Colors.white),
          )
        else ...[
          FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(latest.average!.toStringAsFixed(2), style: number(64, color: Colors.white)),
          ),
          const SizedBox(height: 6),
          Text(
            'Latest score, from ${plural(latest.cuppers, 'blind cupper')} '
            'on ${dateOf(latest.revealedAt)}',
            style: const TextStyle(color: Palette.onDark),
            textAlign: TextAlign.center,
          ),
          if (notes.isNotEmpty) ...[
            const SizedBox(height: 10),
            Text(
              _notesOf(context, notes),
              style: bold.copyWith(color: Palette.goldLight),
              textAlign: TextAlign.center,
            ),
          ],
        ],
      ],
    );
  }
}

class _Fact extends StatelessWidget {
  const _Fact(this.name, this.value);

  final String name;
  final String value;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Container(
      padding: const EdgeInsets.symmetric(vertical: 12),
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: Palette.line)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(name, style: quiet.copyWith(fontSize: 15)),
          Text(value, style: bold.copyWith(fontSize: 17)),
        ],
      ),
    ),
  );
}

class _Cupping extends StatelessWidget {
  const _Cupping(this.cupping, {required this.onTap});

  final LotCupping cupping;

  /// Null when this person cannot open the session.
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final notes = _notesOf(context, cupping.notes);
    return Semantics(
      button: onTap != null,
      child: InkWell(
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 16),
          decoration: const BoxDecoration(
            border: Border(top: BorderSide(color: Palette.line)),
          ),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(cupping.sessionName, style: bold.copyWith(fontSize: 17)),
                    Text(
                      '${dateOf(cupping.revealedAt)}, '
                      '${cupping.kind == TableKind.open ? 'an open table, so it does not count' : plural(cupping.cuppers, 'blind cupper')}, ${cupping.form}',
                      style: quiet,
                    ),
                    if (notes.isNotEmpty) Text(notes, style: quiet),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 96),
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  child: Text(cupping.average?.toStringAsFixed(2) ?? '\u2013', style: number(26)),
                ),
              ),
              if (onTap != null) const Icon(Icons.chevron_right_rounded, color: Palette.muted),
            ],
          ),
        ),
      ),
    );
  }
}

/// Where the points of an ECX sheet come from.
class _EcxPoints extends StatelessWidget {
  const _EcxPoints(this.sheet, {required this.declared});

  final EcxSheet sheet;

  /// The grade in the details of the lot.
  final String? declared;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      for (final problem in sheet.problems)
        Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: Text(problem, style: const TextStyle(color: Palette.defect)),
        ),
      for (final note in [
        ...sheet.notes,
        if (declared case final declared? when sheet.grade != null && sheet.grade != declared)
          'The details of this lot say ${gradeName(declared)}.',
      ])
        Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(note)),
      for (final part in sheet.parts)
        if (sheet.pointsOf(part) case final points?)
          MergeSemantics(
            child: Container(
              padding: const EdgeInsets.symmetric(vertical: 10),
              decoration: const BoxDecoration(
                border: Border(top: BorderSide(color: Palette.line)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Wrap(
                    alignment: WrapAlignment.spaceBetween,
                    spacing: 12,
                    children: [
                      Text(ecxParts[part]!, style: quiet),
                      Text(sheet.sayPart(part), style: bold),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Expanded(child: EcxBar(points / sheet.mostOf(part))),
                      const SizedBox(width: 12),
                      Text.rich(
                        TextSpan(
                          children: [
                            TextSpan(text: '$points', style: bold),
                            TextSpan(text: ' of ${sheet.mostOf(part)}', style: quiet),
                          ],
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
    ],
  );
}
