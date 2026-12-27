import 'dart:async';

import 'package:clock/clock.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/lab.dart';
import '../core/lot.dart';
import '../core/roast.dart';
import '../core/roasts.dart';
import '../core/table_tools.dart';
import '../core/words.dart';
import '../theme.dart';
import '../widgets/choices.dart';
import '../widgets/controls.dart';
import '../widgets/photo_header.dart';

/// Writes down a roast while it happens or after it. With [known], it completes an older one.
class RoastScreen extends StatefulWidget {
  const RoastScreen({super.key, required this.lab, required this.lot, this.known});

  final Lab lab;
  final Lot lot;
  final SampleRoast? known;

  @override
  State<RoastScreen> createState() => _RoastScreenState();
}

class _RoastScreenState extends State<RoastScreen> {
  static const _typed = ['time', 'firstCrack', 'greenGrams', 'roastedGrams', 'color', 'remarks'];

  late final RoastDraft _draft = switch (widget.known) {
    final known? => RoastDraft.of(known, widget.lab.api.ahead),
    null => _roasts.draftOf(widget.lot.id) ?? RoastDraft(),
  };
  late final Map<String, TextEditingController> _fields = {
    for (final key in _typed) key: TextEditingController(text: _draft[key]),
  };
  String? _problem;

  Roasts get _roasts => widget.lab.roasts;

  @override
  void initState() {
    super.initState();
    TableTools.stayAwake();
  }

  @override
  void dispose() {
    TableTools.maySleep();
    for (final field in _fields.values) {
      field.dispose();
    }
    super.dispose();
  }

  void _change(VoidCallback edit) {
    setState(() {
      edit();
      _problem = null;
    });
    if (widget.known == null) _roasts.keepDraft(widget.lot.id, _draft);
  }

  void _fill(String key, String text) {
    _draft[key] = text;
    _fields[key]!.text = text;
  }

  String get _passed => showTime(clock.now().difference(_draft.startedAt!).inSeconds);

  void _start() {
    HapticFeedback.mediumImpact();
    _change(() {
      _fill('time', '');
      _fill('firstCrack', '');
      _draft.startedAt = clock.now();
    });
  }

  void _crack() {
    HapticFeedback.mediumImpact();
    _change(() => _fill('firstCrack', _passed));
  }

  void _stop() {
    HapticFeedback.mediumImpact();
    _change(() {
      _fill('time', _passed);
      _draft
        ..startedAt = null
        ..roastedAt = clock.now();
    });
  }

  void _cancel() => _change(() {
    _fill('firstCrack', '');
    _draft.startedAt = null;
  });

  Future<void> _chooseTime() async {
    FocusScope.of(context).unfocus();
    final now = clock.now();
    final old = _draft.roastedAt ?? now;
    final day = await showDatePicker(
      context: context,
      initialDate: old,
      firstDate: now.subtract(const Duration(days: 89)),
      lastDate: now,
    );
    if (day == null || !mounted) return;
    final time = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(old));
    if (time == null || !mounted) return;
    _change(
      () => _draft.roastedAt = DateTime(day.year, day.month, day.day, time.hour, time.minute),
    );
  }

  void _save() {
    FocusScope.of(context).unfocus();
    final (:roastedAt, :roast, :problem) = _draft.check(clock.now());
    if (roast == null) return setState(() => _problem = problem);
    // The draft has the time of this phone, and a saved roast the time of the server.
    final onServer = roastedAt.add(widget.lab.api.ahead);
    _roasts.save(widget.lot.id, onServer, roast, id: widget.known?.id);
    if (widget.known == null) _roasts.forgetDraft(widget.lot.id);
    Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SingleChildScrollView(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          PhotoHeader(
            photo: 'lots',
            focus: const Alignment(0, 0.3),
            title: widget.known == null ? 'Roast a sample' : 'Complete the roast',
            lead: widget.lot.name,
            leading: const HeaderBack(),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(gap, 20, gap, 40),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (widget.known == null)
                    _Timer(
                      startedAt: _draft.startedAt,
                      seconds: readTime(_draft['time']) ?? 0,
                      crack: readTime(_draft['firstCrack']),
                      onStart: _start,
                      onCrack: _crack,
                      onStop: _stop,
                      onCancel: _cancel,
                    ),
                  ..._head(
                    'The roast',
                    widget.known == null
                        ? 'The timer fills in the times. You can also type them.'
                        : 'Add what you measured after the roast.',
                  ),
                  const Text('The beans came out', style: bold),
                  Row(
                    children: [
                      Expanded(
                        child: Text(switch (_draft.roastedAt) {
                          null => 'Just now',
                          final time => momentOf(time),
                        }),
                      ),
                      LinkButton('Change', onPressed: _chooseTime),
                    ],
                  ),
                  const SizedBox(height: 10),
                  _field('time', 'Roast time', hint: '9:30', isTime: true),
                  _field('firstCrack', 'First crack at', hint: '7:45', isTime: true),
                  ..._head(
                    'Weight and color',
                    'Measure the color on ground coffee, 30 minutes to 4 hours after the roast. '
                        'You can save now, and add it later.',
                  ),
                  _field('greenGrams', 'Green beans (g)', hint: '100'),
                  _field('roastedGrams', 'Roasted beans (g)', hint: '86'),
                  _field('color', 'Color (Agtron Gourmet)', hint: '63'),
                  ..._head(
                    'Is something wrong with it?',
                    'Do not cup such a roast. The SCA asks to roast the sample again.',
                  ),
                  for (final MapEntry(key: id, value: words) in roastProblems.entries)
                    ChoiceRow(
                      words,
                      isChosen: _draft.problems.contains(id),
                      onTap: () => _change(() => _draft.toggleProblem(id)),
                    ),
                  const SizedBox(height: 20),
                  Labelled(
                    'Remarks',
                    child: TextField(
                      controller: _fields['remarks'],
                      maxLength: 300,
                      minLines: 3,
                      maxLines: 6,
                      textCapitalization: TextCapitalization.sentences,
                      decoration: const InputDecoration(counterText: ''),
                      onChanged: (text) => _change(() => _draft['remarks'] = text),
                    ),
                  ),
                  const SizedBox(height: 28),
                  if (_problem case final problem?) ...[
                    Notice(problem, isProblem: true),
                    const SizedBox(height: 16),
                  ],
                  GoldButton('Save the roast', onPressed: _save),
                ],
              ),
            ),
          ),
        ],
      ),
    ),
  );

  List<Widget> _head(String words, String hint) => [
    const SizedBox(height: 36),
    Semantics(header: true, child: Text(words, style: title(34))),
    const SizedBox(height: 6),
    Text(hint, style: quiet),
    const SizedBox(height: 16),
  ];

  Widget _field(String key, String label, {required String hint, bool isTime = false}) => Padding(
    padding: const EdgeInsets.only(bottom: 14),
    child: Labelled(
      label,
      child: TextField(
        controller: _fields[key],
        maxLength: 6,
        // A keyboard for numbers has no colon on many phones.
        keyboardType: isTime
            ? TextInputType.datetime
            : const TextInputType.numberWithOptions(decimal: true),
        textInputAction: TextInputAction.next,
        decoration: InputDecoration(counterText: '', hintText: hint),
        onChanged: (text) => _change(() => _draft[key] = text),
      ),
    ),
  );
}

/// Runs from the time at which the beans went in, so it is right after a break too.
class _Timer extends StatefulWidget {
  const _Timer({
    required this.startedAt,
    required this.seconds,
    required this.crack,
    required this.onStart,
    required this.onCrack,
    required this.onStop,
    required this.onCancel,
  });

  /// Null when it does not run. Then it shows [seconds].
  final DateTime? startedAt;
  final int seconds;
  final int? crack;
  final VoidCallback onStart;
  final VoidCallback onCrack;
  final VoidCallback onStop;
  final VoidCallback onCancel;

  @override
  State<_Timer> createState() => _TimerState();
}

class _TimerState extends State<_Timer> {
  /// The end of the line under the clock. Most sample roasts are done long before.
  static const _lineSeconds = 15 * 60;

  late final Timer _tick;

  @override
  void initState() {
    super.initState();
    _tick = Timer.periodic(const Duration(milliseconds: 500), (_) {
      if (widget.startedAt != null) setState(() {});
    });
  }

  @override
  void dispose() {
    _tick.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isRunning = widget.startedAt != null;
    final passed = isRunning ? clock.now().difference(widget.startedAt!).inSeconds : widget.seconds;
    final seconds = passed < 0 ? 0 : passed;
    final crack = widget.crack;
    double placeOf(int time) => (time / _lineSeconds).clamp(0.0, 1.0);
    return Container(
      padding: const EdgeInsets.all(22),
      decoration: BoxDecoration(color: Palette.espresso, borderRadius: BorderRadius.circular(12)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Align(
            alignment: Alignment.centerLeft,
            child: FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                showTime(seconds),
                style: bold.copyWith(
                  fontSize: 84,
                  height: 1.1,
                  color: Colors.white,
                  fontFeatures: const [FontFeature.tabularFigures()],
                ),
              ),
            ),
          ),
          const SizedBox(height: 12),
          ExcludeSemantics(
            child: SizedBox(
              height: 24,
              child: Stack(
                alignment: Alignment.centerLeft,
                children: [
                  Container(
                    height: 14,
                    decoration: BoxDecoration(
                      color: const Color(0x1fffffff),
                      borderRadius: BorderRadius.circular(7),
                    ),
                  ),
                  FractionallySizedBox(
                    widthFactor: placeOf(seconds),
                    child: Container(
                      height: 14,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(7),
                        gradient: const LinearGradient(
                          colors: [Color(0xffaab183), Color(0xffd9b25f)],
                        ),
                      ),
                    ),
                  ),
                  if (crack != null)
                    Align(
                      alignment: Alignment(placeOf(crack) * 2 - 1, 0),
                      child: Container(width: 4, height: 24, color: Colors.white),
                    ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
          Text(
            crack != null
                ? 'First crack at ${showTime(crack)}'
                : isRunning
                ? 'Listen for the first crack.'
                : 'Press it when the beans go into the roaster.',
            style: const TextStyle(color: Palette.onDark),
          ),
          const SizedBox(height: 18),
          if (!isRunning)
            GoldButton(seconds > 0 ? 'Start again' : 'Beans in', onPressed: widget.onStart)
          else ...[
            if (crack == null) ...[
              _Outline('First crack', onPressed: widget.onCrack),
              const SizedBox(height: 12),
            ],
            GoldButton('Beans out', onPressed: widget.onStop),
            const SizedBox(height: 4),
            Center(child: HeaderLink('Stop without saving', onPressed: widget.onCancel)),
          ],
        ],
      ),
    );
  }
}

/// The outlined button, on a dark ground.
class _Outline extends StatelessWidget {
  const _Outline(this.text, {required this.onPressed});

  final String text;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    child: Material(
      color: Colors.transparent,
      shape: const StadiumBorder(side: BorderSide(color: Palette.gold, width: 1.5)),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onPressed,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 58),
          child: Center(
            heightFactor: 1,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              child: Text(
                text,
                textAlign: TextAlign.center,
                style: bold.copyWith(fontSize: 17, color: Colors.white),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}
