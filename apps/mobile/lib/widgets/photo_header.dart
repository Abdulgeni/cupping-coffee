import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme.dart' as theme;
import '../theme.dart' show Palette, gap;

/// The name of a screen on a slice of a photo, with the gold curve under it.
class PhotoHeader extends StatelessWidget {
  const PhotoHeader({
    super.key,
    required this.photo,
    required this.title,
    this.lead,
    this.focus = const Alignment(0, 0.36),
    this.actions = const [],
    this.leading,
  }) : _isCup = false;

  /// One steaming cup in the dark, whole, at the end of the words.
  const PhotoHeader.cup({
    super.key,
    required this.title,
    this.lead,
    this.actions = const [],
    this.leading,
  }) : photo = 'steam',
       focus = const Alignment(0, -0.28),
       _isCup = true;

  /// The name of a file in assets/photos.
  final String photo;
  final String title;
  final String? lead;
  final Alignment focus;
  final List<Widget> actions;
  final Widget? leading;
  final bool _isCup;

  @override
  Widget build(BuildContext context) {
    // Large letters need the whole width, and then the photo goes behind them.
    final isBeside = _isCup && MediaQuery.textScalerOf(context).scale(10) <= 13;
    return _header(isBeside);
  }

  Widget _header(bool isBeside) => AnnotatedRegion(
    value: SystemUiOverlayStyle.light,
    child: ColoredBox(
      color: Palette.espresso,
      child: Stack(
        children: [
          if (isBeside)
            Positioned.fill(child: _Cup(photo, focus))
          else ...[
            Positioned.fill(child: Photo(photo, focus: focus)),
            const Positioned.fill(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    colors: [Color(0xd91b100a), Color(0x731b100a)],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                ),
              ),
            ),
          ],
          const Positioned(left: 0, right: 0, bottom: -1, height: 32, child: GoldCurve()),
          SafeArea(
            bottom: false,
            child: ConstrainedBox(
              constraints: BoxConstraints(minWidth: double.infinity, minHeight: isBeside ? 190 : 0),
              child: Padding(
                padding: EdgeInsets.fromLTRB(gap, _hasLine ? 6 : 26, gap, 48),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (_hasLine) ...[
                      Row(
                        children: [
                          Expanded(child: _leading),
                          ...actions,
                        ],
                      ),
                      const SizedBox(height: 6),
                    ],
                    Semantics(
                      header: true,
                      child: _beside(
                        isBeside,
                        Text(title, style: theme.title(isBeside ? 28 : 32, color: Colors.white)),
                      ),
                    ),
                    if (lead case final lead?)
                      Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: _beside(
                          isBeside,
                          Text(lead, style: const TextStyle(fontSize: 17, color: Palette.onDark)),
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    ),
  );

  /// Words never run over the bright cup.
  Widget _beside(bool isBeside, Widget words) => isBeside
      ? FractionallySizedBox(widthFactor: 0.62, alignment: Alignment.centerLeft, child: words)
      : words;

  /// The first line, with the way back or the brand.
  bool get _hasLine => leading != null || actions.isNotEmpty;

  /// Gets smaller before it pushes the actions off the screen.
  Widget get _leading => Align(
    alignment: Alignment.centerLeft,
    child: FittedBox(fit: BoxFit.scaleDown, child: leading),
  );
}

/// The photo melts into the dark on the side of the words.
class _Cup extends StatelessWidget {
  const _Cup(this.photo, this.focus);

  final String photo;
  final Alignment focus;

  @override
  Widget build(BuildContext context) => FractionallySizedBox(
    alignment: Alignment.centerRight,
    widthFactor: 0.56,
    child: ShaderMask(
      blendMode: BlendMode.dstIn,
      shaderCallback: (box) => const LinearGradient(
        colors: [Colors.transparent, Colors.black, Colors.black, Colors.transparent],
        stops: [0, 0.3, 0.84, 1],
      ).createShader(box),
      child: Photo(photo, focus: focus),
    ),
  );
}

class Photo extends StatelessWidget {
  const Photo(this.name, {super.key, this.focus = Alignment.center});

  final String name;
  final Alignment focus;

  @override
  Widget build(BuildContext context) => Image.asset(
    'assets/photos/$name.jpg',
    fit: BoxFit.cover,
    alignment: focus,
    excludeFromSemantics: true,
  );
}

class GoldCurve extends StatelessWidget {
  const GoldCurve({super.key});

  @override
  Widget build(BuildContext context) => CustomPaint(painter: _CurvePainter());
}

class _CurvePainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    canvas
      ..scale(size.width / 390, size.height / 76)
      ..drawPath(
        Path()
          ..moveTo(0, 60)
          ..cubicTo(130, 74, 210, 18, 390, 6)
          ..lineTo(390, 78)
          ..lineTo(0, 78)
          ..close(),
        Paint()..color = Palette.ground,
      )
      ..drawPath(
        Path()
          ..moveTo(0, 56)
          ..cubicTo(130, 70, 208, 10, 390, 0)
          ..lineTo(390, 7)
          ..cubicTo(212, 20, 132, 76, 0, 61)
          ..close(),
        Paint()..color = Palette.gold,
      );
  }

  @override
  bool shouldRepaint(_CurvePainter old) => false;
}

/// White text on a photo that can be pressed.
class HeaderLink extends StatelessWidget {
  const HeaderLink(this.text, {super.key, required this.onPressed});

  final String text;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => TextButton(
    onPressed: onPressed,
    style: TextButton.styleFrom(
      foregroundColor: Colors.white,
      minimumSize: const Size(48, 48),
      padding: const EdgeInsets.symmetric(horizontal: 8),
    ),
    child: Text(
      text,
      style: const TextStyle(
        fontFamily: 'InstrumentSans',
        fontSize: 16,
        fontWeight: FontWeight.w600,
        decoration: TextDecoration.underline,
        decorationColor: Colors.white,
      ),
    ),
  );
}

/// The way back, in white on a photo.
class HeaderBack extends StatelessWidget {
  const HeaderBack({super.key});

  @override
  Widget build(BuildContext context) => Transform.translate(
    offset: const Offset(-12, 0),
    child: const BackButton(color: Colors.white),
  );
}
