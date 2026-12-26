/// What a printed code or a link to the website asks for.
sealed class AppLink {
  const AppLink();

  /// Null for every page that this app does not have.
  static AppLink? read(Uri address) => switch (address.pathSegments) {
    ['lots', final id] when _isId(id) => LotLink(id),
    ['sessions', final id] when _isId(id) => SessionLink(id),
    ['sessions', final id, 'score'] when _isId(id) => SessionLink(
      id,
      coffeeId: address.queryParameters['coffee'],
    ),
    _ => null,
  };

  /// The website also has pages such as /lots/new.
  static bool _isId(String text) => _id.hasMatch(text);
  static final _id = RegExp(r'^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$');
}

final class LotLink extends AppLink {
  const LotLink(this.lotId);

  final String lotId;
}

final class SessionLink extends AppLink {
  const SessionLink(this.sessionId, {this.coffeeId});

  final String sessionId;

  /// Starts scoring at this coffee.
  final String? coffeeId;
}
