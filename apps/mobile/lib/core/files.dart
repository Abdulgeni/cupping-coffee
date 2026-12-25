import 'dart:convert';
import 'dart:io';

import 'package:cupping_protocols/cupping_protocols.dart' show Json;

/// Small JSON files that stay on the phone after the app closes.
final class Files {
  Files(this.folder);

  final Directory folder;

  File _file(String name) => File('${folder.path}/${Uri.encodeComponent(name)}.json');

  Json? read(String name) {
    try {
      return jsonDecode(_file(name).readAsStringSync()) as Json;
    } on Exception {
      return null;
    } on TypeError {
      return null;
    }
  }

  void write(String name, Json value) {
    try {
      folder.createSync(recursive: true);
      // First beside it, then in its place: a dead battery never leaves half a file.
      final next = File('${_file(name).path}.new')
        ..writeAsStringSync(jsonEncode(value), flush: true);
      next.renameSync(_file(name).path);
    } on FileSystemException {
      // The phone is full. The copy on the server still works.
    }
  }

  void delete(String name) {
    try {
      _file(name).deleteSync();
    } on FileSystemException {
      // It was not there.
    }
  }

  Iterable<String> get names => !folder.existsSync()
      ? const []
      : [
          for (final file in folder.listSync().whereType<File>())
            if (file.path.endsWith('.json'))
              Uri.decodeComponent(file.uri.pathSegments.last.replaceFirst('.json', '')),
        ];
}
