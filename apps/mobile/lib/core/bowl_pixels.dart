import 'dart:math';
import 'dart:typed_data';

/// Draws a cupping bowl of coffee seen from above. Flavor colors tint its crema.
/// The same drawing as packages/brand/src/bowl.ts, so a coffee looks the same everywhere.

typedef BowlOptions = ({List<String> colors, int seed, int pixels});
typedef _Rgb = (double, double, double);

const List<_Rgb> _coffee = [
  (24, 11, 6),
  (58, 28, 14),
  (126, 70, 32),
  (196, 133, 72),
  (238, 200, 146),
];

/// Where the coffee ends and the porcelain begins, as a share of the radius.
const _rim = 0.845;
const _mask = 0xffffffff;

double _clamp(double value, [double low = 0, double high = 1]) => max(low, min(high, value));
double _mix(double a, double b, double t) => a + (b - a) * t;
_Rgb _blend(_Rgb a, _Rgb b, double t) =>
    (_mix(a.$1, b.$1, t), _mix(a.$2, b.$2, t), _mix(a.$3, b.$3, t));
_Rgb _pick(List<_Rgb> list, double index) => list[index.floor().clamp(0, list.length - 1)];
_Rgb _parse(String hex) {
  final value = int.parse(hex.substring(1), radix: 16);
  return ((value >> 16).toDouble(), ((value >> 8) & 255).toDouble(), (value & 255).toDouble());
}

double Function() _randomFrom(int seed) {
  var state = (seed * 2654435 + 49297) & _mask;
  return () {
    state = (state + 0x6d2b79f5) & _mask;
    var t = ((state ^ (state >> 15)) * (1 | state)) & _mask;
    t = (((t + (t ^ (t >> 7)) * (61 | t)) & _mask) ^ t) & _mask;
    return (t ^ (t >> 14)) / 4294967296;
  };
}

final class _Noise {
  _Noise(double Function() random) {
    for (var i = 0; i < _lattice.length; i++) {
      _lattice[i] = random();
    }
  }

  final _lattice = Float32List(4096);

  double _at(int x, int y) => _lattice[(x & 63) + (y & 63) * 64];

  /// Smooth random hills.
  double plain(double x, double y) {
    final col = x.floor();
    final row = y.floor();
    final u = x - col;
    final v = y - row;
    final p = u * u * (3 - 2 * u);
    final q = v * v * (3 - 2 * v);
    return _mix(
      _mix(_at(col, row), _at(col + 1, row), p),
      _mix(_at(col, row + 1), _at(col + 1, row + 1), p),
      q,
    );
  }

  /// The hills with finer detail on top.
  double detailed(double x, double y) =>
      plain(x, y) * 0.57 +
      plain(x * 2.1 + 7, y * 2.1 + 3) * 0.29 +
      plain(x * 4.3 + 1, y * 4.3 + 9) * 0.14;
}

double _porcelain(double radius, double light) {
  final across = max(0.0, (radius - _rim) / (1 - _rim));
  final lip = sin(across * pi);
  final wall = _clamp((0.5 - across) / 0.2);
  return 224 + 28 * lip + light * (18 - 54 * wall) * (1 - lip * 0.45);
}

/// The picture as red, green, blue and opacity.
Uint8ClampedList bowlPixels(BowlOptions options) {
  final (:colors, :seed, :pixels) = options;
  final random = _randomFrom(seed);
  final noise = _Noise(random);
  final palette = [for (final color in colors) _parse(color)];
  final centerX = (random() - 0.5) * 0.3;
  final centerY = (random() - 0.5) * 0.3;
  final twist = 2.6 + random() * 1.4;
  final image = Uint8ClampedList(pixels * pixels * 4);
  final softEdge = 2 / pixels;

  _Rgb coffee(double x, double y, double radius, double light) {
    final dx = x - centerX;
    final dy = y - centerY;
    final reach = 1.1 - sqrt(dx * dx + dy * dy);
    final angle = twist * reach * reach * 1.6;
    final u = dx * cos(angle) - dy * sin(angle) + 5;
    final v = dx * sin(angle) + dy * cos(angle) + 5;
    final warpX = noise.detailed(u * 1.5, v * 1.5);
    final warpY = noise.detailed(u * 1.5 + 11, v * 1.5 + 4);
    final height =
        noise.detailed(u * 1.7 + warpX * 2.4, v * 1.7 + warpY * 2.4) +
        0.02 * noise.plain(u * 34, v * 34);

    final edge = max(0.0, (radius - 0.66) / 0.18);
    final crema = min(1.0, pow(0.5 + 0.5 * sin(height * 21), 1.5) * 0.86 + edge * edge * 0.45);
    final tone = crema * 3.999;
    var color = _blend(_pick(_coffee, tone), _pick(_coffee, tone + 1), tone % 1);

    if (palette.isNotEmpty) {
      final spread = noise.detailed(u * 1.2 + warpY * 1.5 + 20, v * 1.2 + 31);
      final place = _clamp((spread - 0.27) / 0.46, 0, 0.999) * palette.length;
      final tint = _blend(
        _pick(palette, place),
        _pick(palette, place + 1),
        _clamp((place % 1) / 0.3 - 7 / 3),
      );
      final level = 0.34 + 0.85 * crema;
      final glow = 40 * max(0.0, crema - 0.7);
      final lit = (tint.$1 * level + glow, tint.$2 * level + glow, tint.$3 * level + glow);
      color = _blend(color, lit, min(1, crema * 1.5) * 0.64);
    }

    final bubbles = noise.plain(x * 46 + 9, y * 46 + 2) * 0.6 + noise.plain(x * 90, y * 90) * 0.4;
    final foam = max(0.0, bubbles - 0.62) * (0.25 + crema) * (0.6 + edge) * 90;
    final hx = x + 0.3;
    final hy = y + 0.5;
    final shine = exp(-(hx * hx * 7 + hy * hy * 60 + hx * hy * 24)) * 95;
    final shade = 1 - max(0.0, (radius - 0.66) / 0.185) * max(0.0, light) * 0.62;
    return (
      (color.$1 + foam + shine) * shade,
      (color.$2 + foam * 0.86 + shine) * shade,
      (color.$3 + foam * 0.66 + shine) * shade,
    );
  }

  for (var row = 0; row < pixels; row++) {
    for (var col = 0; col < pixels; col++) {
      final x = ((col + 0.5) / pixels) * 2 - 1;
      final y = ((row + 0.5) / pixels) * 2 - 1;
      final radius = sqrt(x * x + y * y);
      if (radius > 1) continue;
      final light = (-(x + y) * sqrt1_2) / max(radius, 0.01);
      final cover = _clamp((radius - _rim) / (softEdge * 1.6) + 0.5);
      var color = cover < 1 ? coffee(x, y, radius, light) : const (0.0, 0.0, 0.0);
      if (cover > 0) {
        final white = _porcelain(radius, light);
        color = _blend(color, (white, white - 2, white - 7), cover);
      }
      final at = (row * pixels + col) * 4;
      image[at] = color.$1.round();
      image[at + 1] = color.$2.round();
      image[at + 2] = color.$3.round();
      image[at + 3] = (255 * min(1, (1 - radius) / softEdge)).round();
    }
  }
  return image;
}
