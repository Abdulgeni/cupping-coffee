import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme.dart' as theme;
import '../theme.dart' show Palette, gap;

/// A photo across the top of a screen, with the gold curve under it.
class PhotoHeader extends StatelessWidget {
  const PhotoHeader({
    super.key,
    required this.photo,
    required this.title,
    this.lead,
    this.focus = const Alignment(0, 0.36),
    this.actions = const [],
    this.leading,
  });

  /// The name of a file in assets/photos.
  final String photo;
  final String title;
  final String? lead;
  final Alignment focus;
  final List<Widget> actions;
  final Widget? leading;

  @override
  Widget build(BuildContext context) => AnnotatedRegion(
    value: SystemUiOverlayStyle.light,
    child: ColoredBox(
      color: Palette.espresso,
      child: Stack(
        children: [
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
          const Positioned(left: 0, right: 0, bottom: -1, height: 60, child: GoldCurve()),
          SafeArea(
            bottom: false,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 250, minWidth: double.infinity),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(gap, 12, gap, 76),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(child: _leading),
                        ...actions,
                      ],
                    ),
                    const SizedBox(height: 28),
                    Semantics(
                      header: true,
                      child: Text(title, style: theme.title(38, color: Colors.white)),
                    ),
                    if (lead case final lead?)
                      Padding(
                        padding: const EdgeInsets.only(top: 10),
                        child: Text(
                          lead,
                          style: const TextStyle(fontSize: 18, color: Palette.onDark),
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

  /// Gets smaller before it pushes the actions off the screen.
  Widget get _leading => Align(
    alignment: Alignment.centerLeft,
    child: FittedBox(fit: BoxFit.scaleDown, child: leading),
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
        Paint()..color = Palette.porcelain,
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
