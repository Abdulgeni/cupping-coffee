import 'dart:async';
import 'dart:isolate';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import '../core/bowl_pixels.dart';
import '../core/tables.dart';

typedef DrawBowl = Future<Uint8List> Function(BowlOptions options);

/// Off the main thread, so that scrolling stays smooth.
Future<Uint8List> _drawAside(BowlOptions options) => Isolate.run(() => drawForScreen(options));

/// The pixels as the screen wants them: color already weakened by the opacity.
Uint8List drawForScreen(BowlOptions options) {
  final image = bowlPixels(options);
  for (var i = 0; i < image.length; i += 4) {
    final opacity = image[i + 3];
    if (opacity == 255) continue;
    for (var c = i; c < i + 3; c++) {
      image[c] = image[c] * opacity ~/ 255;
    }
  }
  return image.buffer.asUint8List();
}

/// The coffee, seen from above. Every code has its own swirl.
class Bowl extends StatefulWidget {
  const Bowl({super.key, required this.code, required this.colors, required this.size});

  final String code;
  final List<String> colors;
  final double size;

  @visibleForTesting
  static DrawBowl draw = _drawAside;

  @override
  State<Bowl> createState() => _BowlState();
}

class _BowlState extends State<Bowl> {
  static const _keep = 40;
  static final Map<String, Future<ui.Image>> _drawn = {};

  ui.Image? _image;
  String? _shown;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _load();
  }

  @override
  void didUpdateWidget(Bowl old) {
    super.didUpdateWidget(old);
    _load();
  }

  Future<void> _load() async {
    final ratio = MediaQuery.devicePixelRatioOf(context).clamp(1.0, 2.0);
    final pixels = (widget.size * ratio).round();
    final key = '${widget.code} $pixels ${widget.colors.join()}';
    if (key == _shown) return;
    _shown = key;
    final drawing = _drawn.remove(key) ?? _draw(pixels);
    _drawn[key] = drawing;
    if (_drawn.length > _keep) _drawn.remove(_drawn.keys.first);
    final image = await drawing;
    if (mounted && _shown == key) setState(() => _image = image);
  }

  Future<ui.Image> _draw(int pixels) async {
    final options = (colors: widget.colors, seed: seedOfCode(widget.code), pixels: pixels);
    final done = Completer<ui.Image>();
    ui.decodeImageFromPixels(
      await Bowl.draw(options),
      pixels,
      pixels,
      ui.PixelFormat.rgba8888,
      done.complete,
    );
    return done.future;
  }

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: Container(
      width: widget.size,
      height: widget.size,
      decoration: const BoxDecoration(
        shape: BoxShape.circle,
        color: Color(0xfff4eee5),
        boxShadow: [BoxShadow(color: Color(0x59281408), blurRadius: 22, offset: Offset(0, 10))],
      ),
      child: RawImage(image: _image, fit: BoxFit.contain, filterQuality: FilterQuality.medium),
    ),
  );
}
