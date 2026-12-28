import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/lab.dart';
import '../core/recipe.dart';
import '../core/table_clock.dart';
import '../core/table_tools.dart';
import '../theme.dart';
import '../widgets/photo_header.dart';
import '../widgets/table_ticker.dart';

/// The clock that lies beside the bowls. It shows codes and never a name, also to the person
/// who set the table, because the cuppers look at this screen.
class ClockScreen extends StatefulWidget {
  const ClockScreen({super.key, required this.lab, required this.sessionId});

  final Lab lab;
  final String sessionId;

  @override
  State<ClockScreen> createState() => _ClockScreenState();
}

class _ClockScreenState extends State<ClockScreen> {
  bool _hasSound = true;
  late final _loader = widget.lab.detail(widget.sessionId)..addListener(_leaveAfterReveal);

  /// The coffees whose crust was due at the last look, and whether the tasting had begun.
  Set<String>? _due;

  @override
  void initState() {
    super.initState();
    _loader.load();
    TableTools.stayAwake();
  }

  @override
  void dispose() {
    _loader.removeListener(_leaveAfterReveal);
    TableTools.maySleep();
    super.dispose();
  }

  void _leaveAfterReveal() {
    if (mounted && _loader.value?.isRevealed == true && ModalRoute.of(context)!.isCurrent) {
      Navigator.pop(context);
    }
  }

  /// Rings for the crust of every coffee, and once when the tasting starts.
  void _ring(TableNow table) {
    final due = {
      for (final coffee in table.bowls)
        ...switch (coffeeClock(table.recipe, coffee.pouredAt, table.now).stage) {
          Stage.breaking => {coffee.id},
          Stage.tasting => {'taste'},
          _ => const <String>{},
        },
    };
    final isNew = _due != null && due.difference(_due!).isNotEmpty;
    _due = due;
    if (!isNew) return;
    HapticFeedback.vibrate();
    if (_hasSound) TableTools.chime();
  }

  Future<void> _undo(String coffeeId) async {
    final messenger = ScaffoldMessenger.of(context);
    final problem = await widget.lab.pours.undo(widget.sessionId, coffeeId);
    if (problem != null) messenger.showSnackBar(SnackBar(content: Text(problem)));
  }

  @override
  Widget build(BuildContext context) => AnnotatedRegion(
    value: SystemUiOverlayStyle.light,
    child: Scaffold(
      backgroundColor: Palette.espresso,
      body: Stack(
        fit: StackFit.expand,
        children: [
          const Positioned.fill(child: Photo('spoons', focus: Alignment(0.2, 0))),
          const Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [Color(0xe61b100a), Color(0xc71b100a), Color(0xf01b100a)],
                ),
              ),
            ),
          ),
          SafeArea(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(gap, 4, gap, 32),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      const HeaderBack(),
                      const Spacer(),
                      IconButton(
                        tooltip: _hasSound ? 'Mute' : 'Unmute',
                        color: Colors.white,
                        icon: Icon(
                          _hasSound ? Icons.volume_up_outlined : Icons.volume_off_outlined,
                        ),
                        onPressed: () => setState(() => _hasSound = !_hasSound),
                      ),
                    ],
                  ),
                  TableTicker(
                    lab: widget.lab,
                    sessionId: widget.sessionId,
                    builder: (context, table) {
                      _ring(table);
                      return _face(table);
                    },
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    ),
  );

  Widget _face(TableNow table) {
    final (:recipe, :bowls, :now, session: _) = table;
    final (:big, :small) = sayStep(recipe, bowls, now);
    final step = tableStep(recipe, bowls, now);
    final next = bowls.where((coffee) => coffee.pouredAt == null).firstOrNull?.id;
    final pours = widget.lab.pours;
    final note =
        pours.refusal ??
        (pours.isWaiting(widget.sessionId)
            ? 'No connection. The clock runs here, and reaches the others later.'
            : null);
    return Column(
      children: [
        const SizedBox(height: 8),
        Text(
          big,
          textAlign: TextAlign.center,
          style: title(
            step.left > Duration.zero ? 92 : 46,
            color: step.what == StepKind.breakCrust ? Palette.goldLight : Colors.white,
          ).copyWith(fontFeatures: const [FontFeature.tabularFigures()]),
        ),
        const SizedBox(height: 12),
        Text(
          small,
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 18, color: Palette.onDark),
        ),
        const SizedBox(height: 32),
        LayoutBuilder(
          builder: (context, box) {
            final width = min((box.maxWidth - 20) / 2, 200.0);
            return Wrap(
              alignment: WrapAlignment.center,
              spacing: 20,
              runSpacing: 28,
              children: [
                for (final coffee in bowls)
                  SizedBox(
                    width: width,
                    child: _Bowl(
                      coffee: coffee,
                      recipe: recipe,
                      now: now,
                      isNext: coffee.id == next,
                      onPour: () {
                        HapticFeedback.mediumImpact();
                        pours.pour(widget.sessionId, coffee.id);
                      },
                      onUndo: () => _undo(coffee.id),
                    ),
                  ),
              ],
            );
          },
        ),
        if (note != null)
          Padding(
            padding: const EdgeInsets.only(top: 28),
            child: Semantics(
              liveRegion: true,
              child: Text(
                note,
                textAlign: TextAlign.center,
                style: const TextStyle(color: Palette.onDark),
              ),
            ),
          ),
      ],
    );
  }
}

class _Bowl extends StatelessWidget {
  const _Bowl({
    required this.coffee,
    required this.recipe,
    required this.now,
    required this.isNext,
    required this.onPour,
    required this.onUndo,
  });

  final Bowls coffee;
  final Recipe recipe;
  final DateTime now;

  /// The water goes into these bowls next.
  final bool isNext;
  final VoidCallback onPour;
  final VoidCallback onUndo;

  @override
  Widget build(BuildContext context) {
    final clock = coffeeClock(recipe, coffee.pouredAt, now);
    final isDue = clock.stage == Stage.breaking;
    return Opacity(
      opacity: clock.stage == Stage.cold ? 0.55 : 1,
      child: Column(
        children: [
          AspectRatio(
            aspectRatio: 1,
            child: CustomPaint(
              painter: _BowlPainter(clock.stage, shareOf(recipe, clock)),
              child: FractionallySizedBox(
                widthFactor: 0.6,
                heightFactor: 0.4,
                child: FittedBox(
                  child: Text(
                    coffee.code,
                    style: number(52, color: isDue ? Palette.espresso : Colors.white),
                  ),
                ),
              ),
            ),
          ),
          const SizedBox(height: 12),
          if (clock.stage == Stage.dry)
            _WaterButton(code: coffee.code, isNext: isNext, onPressed: onPour)
          else
            ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 48),
              child: Center(
                heightFactor: 1,
                child: Text(
                  sayStage(clock),
                  textAlign: TextAlign.center,
                  style: bold.copyWith(
                    fontSize: 18,
                    color: Colors.white,
                    fontFeatures: const [FontFeature.tabularFigures()],
                  ),
                ),
              ),
            ),
          if (clock.stage == Stage.steeping)
            Semantics(
              label: 'Wrong tap on ${coffee.code}',
              button: true,
              excludeSemantics: true,
              onTap: onUndo,
              child: HeaderLink('Wrong tap', onPressed: onUndo),
            ),
        ],
      ),
    );
  }
}

class _WaterButton extends StatelessWidget {
  const _WaterButton({required this.code, required this.isNext, required this.onPressed});

  final String code;
  final bool isNext;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Water is in for $code',
    button: true,
    excludeSemantics: true,
    onTap: onPressed,
    child: Material(
      color: isNext ? Palette.goldLight : Colors.transparent,
      shape: StadiumBorder(side: BorderSide(color: isNext ? Palette.goldLight : Palette.gold)),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onPressed,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 56),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            child: Center(
              heightFactor: 1,
              child: Text(
                'Water is in',
                textAlign: TextAlign.center,
                style: bold.copyWith(color: isNext ? Palette.espresso : Colors.white),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

/// A bowl from above. The gold line runs around it until the next thing to do.
class _BowlPainter extends CustomPainter {
  const _BowlPainter(this.stage, this.share);

  final Stage stage;
  final double share;

  @override
  void paint(Canvas canvas, Size size) {
    final center = size.center(Offset.zero);
    final radius = size.shortestSide / 2;
    final line = radius * 0.09;
    final rim = Rect.fromCircle(center: center, radius: radius - line / 2);
    canvas
      ..drawCircle(
        center + Offset(0, radius * 0.1),
        radius * 0.96,
        Paint()
          ..color = const Color(0x73000000)
          ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 14),
      )
      ..drawCircle(center, radius, Paint()..color = const Color(0xffdccbb2))
      ..drawCircle(center, radius - line, Paint()..color = Palette.porcelain)
      ..drawArc(
        rim,
        -pi / 2,
        2 * pi * share,
        false,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = line
          ..color = Palette.goldDark,
      );
    final coffee = Rect.fromCircle(center: center, radius: radius * 0.82);
    canvas
      ..drawOval(
        coffee,
        Paint()
          ..color = switch (stage) {
            Stage.dry => const Color(0xff7c5233),
            Stage.steeping => const Color(0xff5a3820),
            Stage.breaking => Palette.goldLight,
            _ => const Color(0xff2f1a0e),
          },
      )
      ..drawOval(
        coffee,
        Paint()
          ..shader = const RadialGradient(
            center: Alignment(-0.16, -0.28),
            radius: 0.68,
            colors: [Color(0x33ffffff), Color(0x00ffffff), Color(0x00000000), Color(0x80000000)],
            stops: [0, 0.45, 0.45, 1],
          ).createShader(coffee),
      );
  }

  @override
  bool shouldRepaint(_BowlPainter old) => old.stage != stage || old.share != share;
}
