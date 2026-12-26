import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:clock/clock.dart';
import 'package:http/http.dart' as http;

/// What the server said. Status 0 means that there was no answer.
final class Answer {
  const Answer(this.status, [this.data]);

  final int status;
  final Object? data;

  bool get ok => status >= 200 && status < 300;
}

/// Talks to the same server as the website, with the same login cookie.
final class Api {
  Api({required this.base, http.Client? client}) : _client = client ?? http.Client();

  static final _login = RegExp(r'^(__Secure-)?addis\.session_token=[^;]+');

  /// For example https://addis-cupping.onrender.com
  final String base;
  final http.Client _client;

  /// The login. Null when signed out.
  String? cookie;

  /// How far the clock of the server is ahead of the one in this phone. Phones can be
  /// minutes apart, and all of them have to show the same table clock.
  Duration ahead = Duration.zero;

  /// Small differences are noise from the network, and following them would make a clock jump.
  static const _noise = Duration(seconds: 2);

  DateTime get serverNow => clock.now().add(ahead);

  void _learnTime(String? date, DateTime askedAt) {
    if (date == null) return;
    final took = clock.now().difference(askedAt);
    // A slow answer does not say well when the server wrote it.
    if (took > const Duration(seconds: 5)) return;
    try {
      final time = HttpDate.parse(date).add(const Duration(milliseconds: 500));
      final found = time.difference(askedAt.add(took ~/ 2));
      if ((found - ahead).abs() > _noise) ahead = found;
    } on HttpException {
      // Not a time.
    }
  }

  /// Called when the server no longer accepts the login.
  void Function()? onSignedOut;

  Future<Answer> get(String path) => send('GET', path);

  Future<Answer> send(
    String method,
    String path, {
    Object? body,
    // The free server sleeps, and needs about a minute to wake up.
    Duration timeout = const Duration(seconds: 90),
  }) async {
    final response = await _ask(method, path, body, timeout);
    if (response == null) return const Answer(0);
    try {
      final text = utf8.decode(response.bodyBytes);
      return Answer(response.statusCode, text.isEmpty ? null : jsonDecode(text));
    } on FormatException {
      // Not our server: a Wi-Fi login page, or the host while it wakes up.
      return const Answer(0);
    }
  }

  /// A PDF file. Its data is a [Uint8List] when the answer is ok.
  Future<Answer> pdf(String path) async {
    final response = await _ask('GET', path, null, const Duration(seconds: 90));
    if (response == null) return const Answer(0);
    final isPdf = response.headers['content-type']?.startsWith('application/pdf') ?? false;
    if (response.statusCode == 200 && !isPdf) return const Answer(0);
    return Answer(response.statusCode, response.bodyBytes);
  }

  /// Null when there was no answer.
  Future<http.Response?> _ask(String method, String path, Object? body, Duration timeout) async {
    final used = cookie;
    final request = http.Request(method, Uri.parse('$base/api$path'))
      ..followRedirects = false
      ..headers.addAll({'accept': 'application/json, application/pdf', 'origin': base});
    if (used != null) request.headers['cookie'] = used;
    if (body != null) {
      request.headers['content-type'] = 'application/json';
      request.bodyBytes = utf8.encode(jsonEncode(body));
    }
    final askedAt = clock.now();
    try {
      final response = await _client.send(request).then(http.Response.fromStream).timeout(timeout);
      _learnTime(response.headers['date'], askedAt);
      for (final line in response.headersSplitValues['set-cookie'] ?? <String>[]) {
        final login = _login.stringMatch(line);
        if (login != null) cookie = login;
      }
      // An answer to an old login says nothing about the one in use now.
      if (response.statusCode == 401 && used != null && used == cookie) {
        onSignedOut?.call();
      }
      return response;
    } on TimeoutException {
      return null;
    } on IOException {
      return null;
    } on http.ClientException {
      return null;
    }
  }
}

/// The words for an answer that is not good news.
String problem(int status, [Map<int, String> known = const {}]) =>
    known[status] ??
    switch (status) {
      429 => 'Too many tries. Wait one minute, then try again.',
      0 || >= 500 => 'The server did not answer. Check your internet, then try again.',
      _ => 'That did not work. Check what you typed, then try again.',
    };
