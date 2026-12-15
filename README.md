# Меч-факел / Supernova

2D pixel-art игра команды «Сверхновая» на Construct 3, учебный проект УрФУ ИРИТ-РТФ 2026.

- game/ — рабочие исходники Construct 3.
- assets/ — исходные графические материалы и правила команды.
- docs/ — контекст, аудит и порядок работы.
- tools/ — сборка архива и проверки логики.

[Инструкция команды, схема модулей и проверка R04](docs/DEVELOPMENT.md)

## Открытие в Construct

В текущем интерфейсе используйте **Open local file** и выберите свежий Supernova_*.c3p в корне этого репозитория. Архив является снимком исходников; после изменений требуется новая сборка. project.c3proj через этот пункт не открывается.

## Сборка

Запустите из корня в PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File tools/Build-Project.ps1
```

Архив с датой и временем появится в корне проекта. Это упаковка исходников для Construct, не экспорт готовой игры.

## Проверки

При доступном Node.js:

```text
node --experimental-vm-modules tools/test-game.mjs
```

Проверки используют подставные игровые объекты. Preview в Construct необходим для проверки API движка, движения, коллизий и анимаций.

Старые Supernova_Project_Game*.c3p удалены из рабочего дерева по указанию пользователя; остаются в истории Git. Исходный репозиторий команды сохранён как upstream, рабочий origin — [decimort/Swordflasher](https://github.com/decimort/Swordflasher).

Текущие изменения и ограничения проверки — в docs/CHANGELOG.md. Добавление врагов через общий реестр — в docs/ENEMIES.md.
