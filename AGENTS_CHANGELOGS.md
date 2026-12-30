### 2026-05-12 19:27:17

- Кружки последних запусков на странице проектов приведены к стилистике страницы расписаний: размер 22px, увеличенный интервал, мягкая pulse-анимация для running и без внешнего ping-кольца.
- Окно информации по клику на кружок оформлено по паттерну `/profile/schedule`: статусный badge в заголовке, затемнённый blur-backdrop, карточки запусков, duration, started/finished grid и отдельные блоки ошибок/причин остановки.
- История запусков осталась инлайн в строке проекта, без переноса в нижний schedule-блок.
- Проверка: `npm run build`.

### 2026-05-12 19:29:42

- Исправлены скругления в окне информации запусков на странице проектов: радиусы заданы явными пикселями вместо множителей MUI `sx`, чтобы окно, badge, карточки и блок ошибок соответствовали `/profile/schedule`.
- Проверка: `npm run build`.

### 2026-05-12 19:59:30

- В `projectsApi` добавлена обертка для `GET /projects/search` с trim имени, пагинацией и параметром `include_last_runs`.
- На странице `/projects` добавлен режим полного поиска: обычный ввод продолжает локально фильтровать текущий список, а кнопка `Искать везде` запускает debounced поиск по всем доступным проектам через новый gateway route.
- Результаты полного поиска используют существующие строки проектов, действия, сортировку, пагинацию и обновляются после операций с проектами.
- Проверка: `npm run build`.

### 2026-05-13 11:55:53

- Поиск на странице проектов вынесен в компонент `ProjectsSearch` с локальным режимом по умолчанию, CTA полного поиска в dropdown и badge `везде` внутри input после запуска глобального поиска.
- Убрана отдельная кнопка `Искать везде` справа от input; глобальный поиск теперь запускается только кликом по CTA или клавишей Enter при открытом dropdown.
- Добавлены состояния фокуса, закрытия по Escape/click outside, очистки с возвратом фокуса и автоматического возврата из полного поиска в локальный режим при новом вводе.
- Проверка: `npm run build`.

### 2026-05-13 12:10:27

- На странице проектов доработано drag-and-drop перемещение проектов в папки: активный перенос теперь хранится в React-состоянии, поэтому drop-зоны папок и breadcrumb работают без чтения `dataTransfer` на `dragover`.
- Добавлен cleanup drag-сессии через `dragEnd`, fallback чтения payload на `drop`, защита от перемещения в текущую папку и стабильное состояние hover у папки при движении над вложенными элементами.
- Оптимистичное скрытие перемещаемого проекта теперь привязано к исходной папке, чтобы проект не пропадал в целевой папке после обновления списка.
- Проверка: `npm run build`.

### 2026-05-13 12:29:04

- Обновлен `projectsApi.search` под новый контракт `GET /projects/search`: добавлен параметр `item_type`, удален устаревший `store_enabled`, по умолчанию запрашиваются папки и проекты через `itemType: 'all'`.
- Глобальный поиск на странице проектов теперь использует mixed `ProjectFolderItemSchema[]` напрямую, без преобразования результатов в project-only список.
- Счетчик полного поиска переименован с количества проектов на количество элементов, так как backend возвращает и папки, и проекты.
- Проверка: `npm run build`.

### 2026-05-13 13:28:01

- Исправлено позиционирование меню выбора количества строк на странице проектов: popup центрируется относительно кнопки размера страницы.
- Добавлено закрытие меню выбора количества строк по клику вне контрола через document-level `mousedown` и ref на `PageSizeControl`.
- Проверка: `npm run build`.

### 2026-05-13 13:35:21

- Выровнена высота кнопки `Фильтры` в toolbar страницы проектов с соседними inline-кнопками за счет унификации padding, font size, border и wrapper display.
- Проверка: `npm run build`.

### 2026-05-15 11:26:46

- Выполнен рефактор `MyStorage`: логика дерева файловых хранилищ, CRUD-операции, загрузка и скачивание вынесены в новый reusable-компонент `FileStorageBrowserTree` внутри `src/entities/data/storage`.
- Добавлен общий слой для файловых хранилищ: helper `fileTree`, generic picker `FileStorageTreePicker` и совместимый wrapper `S3FileTreePicker`, чтобы сохранить работу существующих node extensions.
- В sidebar добавлена полноценная поддержка `ftp` и `sftp` наряду с `s3`: корневые иконки и подписи теперь зависят от типа подключения, а пустое состояние стало общим для файловых подключений.
- Добавлены тесты на metadata mapping файловых подключений, generic picker и wiring `MyStorage` для `s3`/`ftp`/`sftp`.
- Проверка: `npm run test:run -- src/entities/data/storage/ui/fileTree.test.tsx src/entities/data/storage/ui/FileStorageTreePicker/FileStorageTreePicker.test.tsx src/widgets/project-editor/sidebar/ui/Sidebar/MyStorage/MyStorage.test.tsx`, `npm run build`.

### 2026-05-15 13:39:21

- Удалён `MyStorage` и убрана отдельная sidebar-категория `fileTree`; доступ к файловому менеджеру перенесён во вкладку `dbConnections`.
- В `src/entities/data/db-connection/ui/DBConnectionsList` добавлена action-кнопка открытия файлового менеджера только для файловых подключений `s3` / `ftp` / `sftp`, а `DBConnectionsManager` теперь открывает отдельный диалог для выбранного подключения.
- В `src/entities/data/storage` добавлены новый `FileStorageManager` и `FileStorageManagerDialog`, поддерживающие просмотр дерева, создание/удаление/переименование директорий, загрузку/удаление/переименование файлов и обновление каталога.
- Storage API и hook обновлены под новый контракт `gatewayClient`: добавлены `upload/file`, `path/rename` и `path/move`; загрузка файлов в новом manager переведена с presign-flow на прямой gateway upload endpoint.
- Добавлен тест на условный показ action-кнопки файлового менеджера в `DBConnectionsList`.
- Проверка: `npm run test:run -- src/entities/data/db-connection/ui/DBConnectionsList/DBConnectionsList.test.tsx src/entities/data/storage/ui/FileStorageTreePicker/FileStorageTreePicker.test.tsx src/entities/data/storage/ui/fileTree.test.tsx`, `npm run build`.

### 2026-05-15 13:55:06

- Устранено нарушение FSD-границ: `src/entities/data/db-connection` больше не импортирует `src/entities/data/storage`.
- Логика открытия и рендера `FileStorageManagerDialog` перенесена из `DBConnectionsManager` на уровень `src/widgets/project-editor/sidebar/ui/Sidebar`, где теперь происходит композиция `db-connection` и `storage`.
- `DBConnectionsManager` оставлен владельцем списка и CRUD-операций подключений и теперь только прокидывает `onOpenFileManager` в `DBConnectionsList`.
- Проверка: `npm run test:run -- src/entities/data/db-connection/ui/DBConnectionsList/DBConnectionsList.test.tsx src/entities/data/storage/ui/FileStorageTreePicker/FileStorageTreePicker.test.tsx src/entities/data/storage/ui/fileTree.test.tsx`, `npm run build`.

### 2026-05-18 12:15:52

- В `PrimitiveNodeInput` добавлена опциональная typed-поддержка встроенных icon actions слева и справа для single-field сценариев: STRING, masked STRING, INT, FLOAT и expression mode.
- `HighlightedSingleLineField` и `HighlightedSingleLineFieldV2` расширены поддержкой `startActions` и `endActions` с сохранением обратной совместимости через legacy-проп `actions`.
- В `ui-kit/components` секция `PrimitiveNodeInput` дополнена демонстрациями left action, right actions и both sides для ручной проверки нового API.

### 2026-06-16 19:13:35

- В sidebar редактора проекта добавлена новая отдельная вкладка `Файловый менеджер` с иконкой в левом rail.
- Реализован новый read-only раздел `FileManagerSection`, который загружает подключения, локально фильтрует записи по `kind='file'`, поддерживает поиск и открывает `file-storage-manager-viewer` по клику на файловое подключение.
- Существующая вкладка `Подключения` сохранена без изменения CRUD-сценариев; фильтрация файловых подключений выполнена локально, чтобы не перетирать общий `dbConnections` slice серверным запросом с `kind=file`.
- Добавлен компонентный тест на отображение только файловых подключений, поиск и открытие viewer.
- Проверка: `npm run test:run -- src/widgets/project-editor/sidebar/ui/Sidebar/FileManagerSection.test.tsx`, `npm run build`.
- Добавлены unit-тесты на новый контракт inline actions, порядок custom/built-in кнопок и обратную совместимость.
- Проверка: `npm run test:run -- src/shared/ui/node-input/__tests__/PrimitiveNodeInput.test.tsx src/shared/ui/node-input/__tests__/HighlightedSingleLineFieldV2.test.tsx`, `npm run build`.

### 2026-05-18 12:58:28

- Обновлены UI-расширения `SaveCSV`, `SaveExcel` и `SaveParquet` под новый backend-контракт: удалены legacy-поля `filename`/`usecols`, `path` переведен на полный относительный target path, для Excel `header` заменен на boolean switch, для CSV добавлены `header` и `single_file`.
- Добавлен общий слой выбора target path для file-storage write-нод: helper’ы нормализации/сборки путей в `src/shared/lib/file-storage-target-path.ts` и reusable-компонент `FileStorageTargetPathSection` на базе `PrimitiveNodeInput` с `inlineActions`.
- `file-storage-manager-viewer` расширен picker-режимом с promise-based API через `useFileStorageManagerViewer.openPicker(...)`: диалог теперь умеет возвращать выбранный файл/папку обратно в node editor и при этом сохраняет существующий viewer-сценарий для sidebar.
- `ExpressionAccordionInput` доработан так, чтобы custom inline actions не пропадали в expression mode у path-полей.
- Добавлены unit-тесты для helper’ов target path и registry picker-запросов.
- Проверка: `npm run test:run -- src/shared/lib/file-storage-target-path.test.ts src/entities/node/file-storage-manager-viewer/model/pickerRequests.test.ts`, `npm run build`.

### 2026-05-18 13:15:39

- Переведены `LoadCSV`, `LoadExcel` и `LoadParquet` на тот же сценарий выбора файлов через `PrimitiveNodeInput` с icon-action, открывающим глобальный `file-storage-manager-viewer` в picker-режиме.
- Для `LoadCSV` сохранен dual-mode UX: в режиме одного файла picker выбирает `.csv`, в режиме pattern picker выбирает папку и автоматически подставляет `*.csv`, при этом ручной ввод glob-пути остается доступным.
- Для `LoadExcel` сохранен ручной ввод glob/mask path, а кнопка picker теперь выбирает `.xlsx`/`.xls` файл без встроенного дерева в ноде.
- Для `LoadParquet` picker поддерживает выбор и parquet-файла, и parquet-каталога, как раньше, но теперь через общий глобальный менеджер.
- Проверка: `npm run build`.

### 2026-05-19 12:20:34

- В `src/widgets/project-editor/file-storage-manager-viewer/ui/index.tsx` переработан layout диалога файлового менеджера: footer с action-кнопками сделан sticky, а `DialogContent` ограничен по высоте viewport и переведен на собственный scroll.
- Высота дерева `FileStorageManager` сделана адаптивной через `clamp(...)`, чтобы при небольшом окне и большом числе файлов/папок кнопки внизу оставались видимыми.
- Проверка: `npm run build`.

### 2026-05-21 18:14:00

- Исправлена логика показа плашки `Не понятна причина ошибки?` в `src/widgets/ai-analysis-banner/AIAnalysisBanner.tsx`: теперь она появляется только после live-перехода `taskExecutionStatus` в `ERROR` для `full`-таска, а не по diff старых ошибок в очереди.
- Для баннера вынесены helper-функции в `src/widgets/ai-analysis-banner/lib.ts`, которые фильтруют stale `ERROR` при первом рендере и дополнительно проверяют, что задача из текущей очереди проекта действительно имеет `mode: 'full'` и статус `ERROR`.
- Добавлены unit-тесты `src/widgets/ai-analysis-banner/lib.test.ts` на сценарии со stale-ошибкой при открытии экрана и с новым live `ERROR`-статусом.
- Проверка: `npm run test:run -- src/widgets/ai-analysis-banner/lib.test.ts`, `npm run build`.

### 2026-05-21 18:19:26

- Полностью отвязана логика плашки `Не понятна причина ошибки?` от очереди задач и sidebar: `src/widgets/ai-analysis-banner/AIAnalysisBanner.tsx` теперь реагирует только на websocket-статусы `TASK_EXECUTION_STATUS` для `full`-задач.
- Упрощены helper’ы в `src/widgets/ai-analysis-banner/lib.ts`: баннер поднимается только на новом live-переходе в `ERROR`, игнорирует stale состояние при первом рендере и сбрасывается при следующем `full`-запуске (`QUEUED`/`RUNNING`/другая task id).
- Обновлены unit-тесты `src/widgets/ai-analysis-banner/lib.test.ts` под новый контракт показа и сброса баннера.
- Проверка: `npm run test:run -- src/widgets/ai-analysis-banner/lib.test.ts`, `npm run build`.

### 2026-05-21 18:23:00

- Исправлено повторное появление плашки после завершения AI-анализа той же ошибочной `full`-задачи: в `src/widgets/ai-analysis-banner/AIAnalysisBanner.tsx` успешный `startAIAnalysis` теперь сразу помечает `task_id` как dismissed и локально сбрасывает активную ошибку баннера.
- Это исключает сценарий, когда баннер временно скрывается только на время `hasActiveAIAnalysis`, а затем снова появляется после завершения анализа без нового запуска `full`-таска.
- Проверка: `npm run test:run -- src/widgets/ai-analysis-banner/lib.test.ts`, `npm run build`.

### 2026-05-22 14:28:34

- В `src/node-extensions/extract/read-variables-from-db/ui/ReadVariablesFromDBEditor.tsx` получение metadata по SQL переведено с `useApiUtils` обратно на прямой вызов `apiUtilsApi.getSqlCodeMetadata(...)`.
- Убрана зависимость effect от Redux-статуса `getSQLCodeMetadataState`, из-за которой результат запроса помечался устаревшим через `sqlRequestVersionRef` и игнорировался.
- Инкремент `requestVersion` перенесен к месту реального старта запроса после guard-проверок, чтобы смена локального/UI state не инвалидировала ответ раньше времени.
- Проверка: `npm run build`.

### 2026-05-25 15:12:08

- Добавлен общий helper `src/shared/lib/db-metadata/index.ts` для нормализации нового и legacy-контракта `DBMetadata`: flatten `databases/schemas/tables`, derived options для баз и схем, поиск таблиц и SQL reference.
- На новый helper переведены `db-target-selector`, `read-table-from-db-v3`, `read-query-from-db-v3`, `read-variables-from-db`, `create-table`, `write-df-to-db-v3`, `write-df-to-db-v2`, legacy `write-df-to-db` и `DatabaseMetadataPanel`, чтобы UI больше не зависел от root `metadata.tables`.
- Обновлена логика показа и валидации database/schema selector’ов под новые бизнес-правила для PostgreSQL, MSSQL, MySQL/MariaDB, ClickHouse, SQLite и Oracle.
- Добавлены и обновлены unit-тесты для нового обхода `DBMetadata`, read-table form и SQL metadata helper’ов.
- Проверка: `npm run test:run -- src/shared/lib/db-metadata/index.test.ts src/node-extensions/extract/read-table-from-db-v3/lib/helpers.test.ts src/node-extensions/extract/read-table-from-db-v3/model/useReadTableFromDBV3Form.test.tsx src/node-extensions/extract/read-query-from-db-v3/lib/metadata.test.ts src/node-extensions/write/write-df-to-db-v3/lib/helpers.test.ts src/node-extensions/extract/read-variables-from-db/lib/helpers.test.ts src/node-extensions/write/write-df-to-db/ui/WriteDataFrameToDB.test.tsx`, `npm run build`.

### 2026-05-26 21:50:57

- Заполнена константа `SQL_CONNECTION_METADATA` в `src/entities/data/db-connection/model/constants/connectionMetadata.ts` для всех SQL-like типов подключений.
- Значения синхронизированы с действующими правилами структуры metadata в `src/shared/lib/db-metadata/index.ts`: PostgreSQL/MSSQL поддерживают базы и схемы, MySQL/Oracle только схемы, ClickHouse только базы, `mongodb` и `custom` не объявляют поддержку этих уровней.

### 2026-05-26 21:52:22

- Расширен тип `SQLConnectionMetadata` в `src/entities/data/db-connection/model/types/metadata.ts`: добавлены атрибуты `dialect`, `defaultPort` и `requiresDriverName`.
- Обновлена константа `SQL_CONNECTION_METADATA` в `src/entities/data/db-connection/model/constants/connectionMetadata.ts` для всех SQL-like типов; `defaultPort` теперь берется из `DEFAULT_SQL_PORTS`, а для `mssql` отдельно отражено требование `driver_name`.

### 2026-06-01 14:55:59

- Дореализована параллельная сущность `src/entities/data/db-connection-v1`: добавлены `api`, `model`, `hooks`, `selectors`, `slice`, `ui` и публичные экспорты для schema-driven работы с `db-connections-v1`.
- В `src/app/providers/store/rootReducer.ts` зарегистрирован новый reducer `dbConnectionsV1`, при этом legacy `dbConnections` оставлен без миграции потребителей.
- Реализован schema-driven manager и modal для V1-подключений с live-каталогом kinds/types/drivers, динамическим рендером `properties` / `secrets` / `driver_options`, поддержкой `smbprotocol` и role-aware правилами override для `user_id` / `organization_id`.
- Добавлены unit-тесты `src/entities/data/db-connection-v1/model/__tests__/adapters.test.ts` и `src/entities/data/db-connection-v1/model/__tests__/slice.test.ts`.
- Проверка: `npm run test:run -- src/entities/data/db-connection-v1/model/__tests__/adapters.test.ts src/entities/data/db-connection-v1/model/__tests__/slice.test.ts`, `npm run build`.

### 2026-06-01 16:55:45

- Потребители проекта переведены со старого `@/entities/data/db-connection` на новый `@/entities/data/db-connection-v1`: обновлены sidebar, `file-storage-manager-viewer` и `ConnectionIDInput`.
- В `src/app/providers/store/rootReducer.ts` runtime-подключение `dbConnections` переведено на `dbConnectionsV1Reducer`, при этом legacy-папка `src/entities/data/db-connection` не изменялась.
- Слой `src/entities/data/storage` расширен поддержкой V1-формы подключения с полем `properties`, чтобы файловый менеджер мог работать с новыми file-connections без адаптации через legacy `connection_properties`.
- В `src/entities/data/db-connection-v1` добавлен guard для поддерживаемых файловых типов и обновлены тесты адаптеров под текущие ограничения TypeScript.
- Проверка: `npm run build`.

### 2026-06-01 21:17:57

- Обновлен UI в `src/entities/data/db-connection-v1/ui` под визуальный шаблон legacy `src/entities/data/db-connection`: менеджер подключений, раскрывающийся список и модальное окно создания/редактирования теперь используют идентичный shell и стили.
- Для `db-connection-v1` добавлены локальные style-файлы `DBConnectionsManager.styles.ts`, `DBConnectionsList.styles.ts` и `DatabaseConnectionCreateUpdateModal.styles.ts`, чтобы повторить старый интерфейс без изменения логики V1-хуков и payload-ов.
- В модальном окне V1 перенесены sidebar типов, header/footer, кнопка проверки подключения со status-state и отдельный modal ошибок; динамические schema-driven поля `properties`, `secrets` и `driver_options` сохранены.
- Проверка: `npm run build` — ошибки в новых UI-файлах устранены; сборка по-прежнему падает на существующем конфликте типов между `dbConnections` и `dbConnectionsV1` в `src/entities/data/db-connection/model/selectors.ts` и `src/entities/data/db-connection/model/slice.ts`.

### 2026-06-02 10:42:27

- В `src/entities/data/db-connection-v1/ui/DatabaseConnectionCreateUpdateModalV1.tsx` объединен пользовательский UX для `properties` и `secrets`: форма теперь показывает единый блок параметров подключения, сортирует типовые поля по приоритету `host/port/database/user/password`, а поля из `secrets` рендерит как скрытые password-input.
- Необязательные поля подключения и драйвера перенесены в accordion `Дополнительные параметры`; `labels` и `metadata` также скрыты в отдельном accordion `Дополнительно`, без изменения backend payload и существующего визуального shell.
- `user_id` и `organization_id` перенесены в нижний accordion `Администрирование`; для модалки и менеджера добавлены пропсы `availableUsers` и `availableOrganizations`, а sidebar теперь подгружает списки admin users / organizations и прокидывает их в `db-connection-v1`.
- Проверка: локальный `prettier` для измененных файлов; `npm run build` по-прежнему падает на существующих ошибках типов в legacy `src/entities/data/db-connection/model/selectors.ts` и `src/entities/data/db-connection/model/slice.ts`, новых ошибок в измененных файлах после правок не осталось.

### 2026-06-02 11:20:54

- В `src/entities/data/db-connection-v1/ui/DatabaseConnectionCreateUpdateModalV1.tsx` пересмотрено правило “главных” полей формы: `port`, `username`, `password`, а также базовые connection-поля вроде `host`, `database`, `share`, `bucket` и `endpoint_url` теперь остаются на основном экране, даже если schema помечает их как необязательные.
- Это исправляет UX для FTP/SFTP/S3 и SQL-like подключений (`clickhouse`, `mongodb`, `mssql`, `mysql`, `oracle`, `postgres`), где часто используемые поля больше не уезжают в accordion `Дополнительные параметры`.
- В `src/entities/data/db-connection-v1/model/adapters.ts` добавлено автозаполнение default port для новых draft-форм: SQL-типы берут порт из `src/shared/lib/db-metadata/constants/dialectMetadata.ts`, а `ftp`/`sftp` получают стандартные `21`/`22`.
- В `src/entities/data/db-connection-v1/model/__tests__/adapters.test.ts` добавлен unit-тест на гидрацию default port для нового SQL draft.
- Проверка: `npm run test:run -- src/entities/data/db-connection-v1/model/__tests__/adapters.test.ts`; `npm run build` по-прежнему падает только на существующем legacy-конфликте типов в `src/entities/data/db-connection/model/selectors.ts` и `src/entities/data/db-connection/model/slice.ts`.

### 2026-06-04 14:38:18

- Обновлен `src/entities/data/storage` под актуальные `db-connection-v1` контракты: legacy-форма `connection_properties` удалена из публичных типов, а файловые подключения теперь типизируются через `properties` и явные ветки `s3` / `ftp` / `sftp`.
- В `src/entities/data/storage/model/helpers.ts` добавлен runtime-адаптер `toFileStorageConnection` и guard `isFileStorageConnection`, чтобы принимать нормализованные объекты подключений снаружи и локально валидировать форму `storage` без небезопасных cast-ов.
- В `src/widgets/project-editor/file-storage-manager-viewer/ui/index.tsx` убран `connection as unknown as FileStorageConnection`; viewer теперь адаптирует подключение через `toFileStorageConnection` перед передачей в `FileStorageManager`.
- Обновлены тесты `src/entities/data/storage/ui/fileTree.test.tsx`: фикстуры переведены на новые `properties`, добавлены проверки успешной адаптации generic record и отклонения legacy-формы.
- Проверка: `npm run test:run -- src/entities/data/storage/ui/fileTree.test.tsx` проходит; `npm run build` больше не содержит ошибок в `storage` и падает только на существующей несвязанной ошибке типов в `src/shared/colors.ts`.

### 2026-06-05 13:58:23

- Исправлена проверка совместимости типов соединений для composite IO-типов вида `A,B,C`: `src/shared/lib/node-io/value.ts` теперь разворачивает такие строки в список типов и сравнивает их как union, а не как одно строковое значение.
- На новый helper переведены проверки соединений в `src/features/node/validate-node-connection/model/hook.ts`, `src/edge-extensions/addNodeBetweenEdge/index.tsx`, `src/entities/project-editor/node-library/ui/NodeLibraryContextMenu/NodeLibraryContextMenu.tsx` и подбор совместимого хендла в `src/widgets/project-editor/graph-editor/ui/GraphEditor.tsx`.
- Добавлен регрессионный тест `src/features/node/validate-node-connection/__tests__/validate-node-connection.test.ts` для кейса `SMB_CONNECTION -> S3_CONNECTION,FTP_CONNECTION,SMB_CONNECTION`.
- Проверка: `npm run test:run -- src/features/node/validate-node-connection/__tests__/validate-node-connection.test.ts src/shared/lib/node-io/__tests__/value.test.ts`.

### 2026-06-08 13:48:43

- Для `load/save csv|excel|parquet` добавлен общий shared-слой `src/features/node/file-storage-target-path/ui/fileStorageConnectionFields.helpers.ts` и `FileStorageConnectionFields.tsx`, который читает скрытую схему `connection_overrides` из node definition, показывает пользователю обычные поля подключения (`Bucket`, `Prefix`, `Initial directory`) и очищает устаревшие значения при смене типа connection.
- На новый shared flow переведены редакторы `src/node-extensions/extract/load-csv/ui/LoadCSVEditor.tsx`, `load-excel`, `load-parquet`, `src/node-extensions/write/save-csv/ui/SaveCSVEditor.tsx`, `save-excel`, `save-parquet`: file picker теперь использует эффективный connection context, а при неразрешённых или сложных `expr` для пути/параметров подключения кнопка `Обзор` блокируется с понятной причиной.
- Расширен viewer/picker стек файловых подключений: `src/entities/node/file-storage-manager-viewer/model/*`, `src/widgets/project-editor/file-storage-manager-viewer/ui/index.tsx`, `src/entities/data/storage/api.ts`, `src/entities/data/storage/ui/FileStorageManager/FileStorageManager.tsx`, `src/entities/data/storage/ui/FileStorageTreePicker/index.tsx` теперь прокидывают context-поля (`bucket`, `prefix`, `initial_directory`) в `/storage/list`, пересчитывают root hint и сбрасывают кеш дерева при смене effective context.
- Обновлены helpers и тесты file-storage: `src/entities/data/storage/model/helpers.ts` теперь учитывает S3 `bucket + prefix` в hint, добавлен `applyFileStorageListContext`, а в `src/entities/data/storage/ui/fileTree.test.tsx`, `src/entities/data/storage/ui/FileStorageTreePicker/FileStorageTreePicker.test.tsx` и новом `src/features/node/file-storage-target-path/ui/fileStorageConnectionFields.helpers.test.ts` покрыты branch mapping, expr-блокировки picker и применение context-полей.
- Проверка: `npm run test:run -- src/entities/data/storage/ui/fileTree.test.tsx src/entities/data/storage/ui/FileStorageTreePicker/FileStorageTreePicker.test.tsx src/features/node/file-storage-target-path/ui/fileStorageConnectionFields.helpers.test.ts`; `npm run build`.

### 2026-06-16 19:31:10

- Во вкладке `Файловый менеджер` sidebar уплотнены карточки файловых подключений: уменьшены внутренние отступы, gap, размер иконки открытия и вертикальные интервалы текста.
- Для карточек добавлены явные `minWidth: 0` и `width: 100%`, а layout имени/типа/иконки перестроен так, чтобы элементы стабильно помещались в обычную ширину sidebar без горизонтального переполнения.
- Логотип подключения слегка уменьшен локально в `FileManagerSection`, не затрагивая остальные места использования `ConnectionLogo`.
- Проверка: `npm run test:run -- src/widgets/project-editor/sidebar/ui/Sidebar/FileManagerSection.test.tsx`, `npm run build`.

### 2026-06-16 19:35:03

- Во `FileManagerSection` исправлен реальный layout карточек файловых подключений: карточка теперь жёстко ограничена шириной контейнера через `width: 100%`, `maxWidth: 100%`, `minWidth: 0`, `boxSizing: border-box` и `overflow: hidden`.
- Карточки дополнительно уплотнены по вертикали: уменьшены paddings/gap, логотип подключения приведён к фактическому размеру `28x28`, имя и hint переведены на более плотные размеры шрифта и line-height.
- Внутренний row переработан в компактный single-row header (`name + type + open-icon`) с `noWrap`, чтобы карточки корректно сжимались вместе с шириной sidebar.
- Проверка: `npm run test:run -- src/widgets/project-editor/sidebar/ui/Sidebar/FileManagerSection.test.tsx`, `npm run build`.

### 2026-06-30 16:00:10

- Добавлены стабильные `data-testid` и вспомогательные `data-*` атрибуты для Playwright-сценариев входа, страницы проектов, граф-редактора, палитры нод, модальных настроек, db/table selectors, Monaco editor и очереди задач.
- Для динамических сущностей использована схема с общим `data-testid` и фильтрацией через `data-project-*`, `data-node-*`, `data-handle-*`, `data-table-*`, `data-task-*`, чтобы не привязывать тесты к CSS-хэшам и динамическим test id.
- Создан отчет `tmp/playwright-testid-report.md` со списком новых селекторов и прежних способов вызова из Playwright-тестов.
- Проверка: `npm run build`; Playwright MCP открыл `http://localhost:5173/`, подтвердил наличие `data-testid` на форме входа и общем confirm dialog, но post-login проверка ограничена ответом `Invalid credentials` на стандартные тестовые данные.

### 2026-06-19 14:16:11

- Добавлена новая защищённая страница `src/pages/HomePage/index.tsx` и виджет `src/widgets/home-dashboard/ui/HomeDashboard.tsx` для маршрута `/home` с hero-блоком, command-bar, секцией `Продолжить работу`, карточками разделов и атмосферным фоном в стиле standalone-референса.
- Домашняя страница подключена к реальным данным через `useCurrentUser`, `useProjects` и `useOrganizations`: реализованы приветствие по локальному времени, выбор организации для `superadmin`, список недавних проектов, переход в редактор проекта и создание нового проекта через существующий `CreateProjectModal`.
- Обновлён `MenuAppBar`: логотип теперь ведёт на `/home`; в `src/App.tsx` зарегистрирован новый route `/home`, при этом текущий redirect с `/` на `/projects` сохранён.
- Добавлены тесты `src/widgets/home-dashboard/ui/HomeDashboard.test.tsx` и обновлён `src/widgets/menu-app-bar/ui/index.test.tsx` под новый маршрут главной страницы.
- Проверка: `npm run test:run -- src/widgets/home-dashboard/ui/HomeDashboard.test.tsx src/widgets/menu-app-bar/ui/index.test.tsx`, `npm run build`.

### 2026-06-19 15:07:35

- На `/home` отключён верхний `MenuAppBar`: `src/widgets/menu-app-bar/ui/index.tsx` теперь не рендерит app bar на маршруте домашней страницы.
- В `src/widgets/home-dashboard/ui/HomeDashboard.tsx` убран switcher организаций и логика фильтрации по `organization_id`; домашняя страница теперь запрашивает проекты через `projectsApi.getItems({ includeLastRuns: true, limit: 5, offset })` без фильтра организации, собирает до 5 project-item и сортирует их по `updated_at` / `created_at`.
- Карточки секции `Продолжить работу` переведены на новые recent-project данные, маркер секции и skeleton-состояние синхронизированы с лимитом в 5 элементов.
- Обновлены тесты `src/widgets/home-dashboard/ui/HomeDashboard.test.tsx` и `src/widgets/menu-app-bar/ui/index.test.tsx` под новый сценарий `/home` без app bar и без переключателя организаций.
- Проверка: `npm run test:run -- src/widgets/home-dashboard/ui/HomeDashboard.test.tsx src/widgets/menu-app-bar/ui/index.test.tsx`, `npm run build`.

### 2026-06-22 17:05:29

- На странице `src/pages/HomePage` через виджет `src/widgets/home-dashboard/ui/HomeDashboard.tsx` немного уменьшена общая ширина контентного контейнера: `maxWidth` снижен с `1060px` до `1000px`, чтобы карточки выглядели менее растянутыми.
- Проверка: визуальная правка, тесты и сборка не запускались.

### 2026-07-01 16:00:39

- В `src/entities/data/db-connection` добавлена поддержка MSSQL Named
  Instance: значение `host` в формате `server\instance` преобразуется в
  payload с отдельными `host` и `instance_name`, а `port` исключается.
- Для MSSQL-формы добавлена фильтрация эффективных полей: `port` скрывается
  при вводе Named Instance, а `instance_name` не показывается отдельным полем;
  при редактировании сохранённого подключения `host` гидрируется обратно в
  формат `server\instance`.
- Добавлены тесты адаптеров для MSSQL TCP и Named Instance, включая валидацию
  некорректного формата `host`.
- Проверка:
  `npm run test:run -- src/entities/data/db-connection/model/__tests__/adapters.test.ts`,
  `npm exec -- prettier --check src/entities/data/db-connection/model/adapters.ts src/entities/data/db-connection/model/hooks/useConnectionForm.ts src/entities/data/db-connection/model/__tests__/adapters.test.ts`,
  `npm run build`.

### 2026-07-01 16:07:28

- Исправлен разбор JSON Schema для `db-connections`: поля `properties` теперь
  собираются из object-union схем `anyOf` / `oneOf`, чтобы MSSQL TCP и Named
  Instance показывали поля подключения в UI.
- Добавлен регрессионный тест, проверяющий, что MSSQL union-схема даёт поля
  `host`, `port`, `username`, `database` и скрытый `instance_name` вместо
  пустого блока с одним `Password`.
- Проверка:
  `npm run test:run -- src/entities/data/db-connection/model/__tests__/adapters.test.ts`,
  `npm exec -- prettier --check src/entities/data/db-connection/model/schema.ts src/entities/data/db-connection/model/__tests__/adapters.test.ts src/entities/data/db-connection/model/adapters.ts src/entities/data/db-connection/model/hooks/useConnectionForm.ts AGENTS_CHANGELOGS.md`,
  `npm run build`.

### 2026-07-01 17:09:15

- Для MSSQL driver options добавлена нормализация input payload: UI и read-модель
  могут использовать `odbc_driver_name`, но create/check/update отправляют в
  generated SDK поле `driver_name` с тем же значением.
- Для нового MSSQL-подключения задан дефолт `ODBC Driver 18 for SQL Server`;
  при редактировании поддержана гидрация значения как из `odbc_driver_name`, так
  и из `driver_name`.
- Расширены тесты адаптеров, проверяющие дефолт ODBC-драйвера и отсутствие
  `odbc_driver_name` в отправляемом payload.
- Проверка:
  `npm run test:run -- src/entities/data/db-connection/model/__tests__/adapters.test.ts`,
  `npm exec -- prettier --check src/entities/data/db-connection/model/adapters.ts src/entities/data/db-connection/model/__tests__/adapters.test.ts`,
  `npm run build`.

### 2026-07-07 12:05:04

- В `src/shared/ui/confirm-dialog/ConfirmDialog.tsx` поднят `z-index` корневого MUI Dialog выше верхнего стандартного слоя темы, чтобы confirm-dialog всегда отображался поверх других модалок и диалогов.

### 2026-07-08 10:21:25

- Для ноды `DataFrameFillNA` добавлено modal-расширение `src/node-extensions/transform/df-fill-na` с выбором колонок входного DataFrame и стратегий заполнения `mean`, `median`, `mode`, `min`, `max`, `ffill`, `bfill`.
- Расширение зарегистрировано в `src/app/providers/node-extensions/registry.ts`; добавлена валидация пустых правил, дублей колонок и колонок, отсутствующих во входных metadata.
- Проверка: `npm run build`.

### 2026-07-16 17:06:50

- Добавлена поддержка сломанных `db-connections` со `state="invalid"`:
  сохранение `issues` и raw-полей, отображение `Broken` в списке подключений и
  вывод проблем в раскрытой карточке.
- Форма редактирования теперь заполняет invalid-подключения из raw-полей, но
  оставляет проблемные поля пустыми и показывает рядом текст issue.
- В `connection-id-input` сломанные подключения остаются видимыми, но недоступны
  для выбора с пояснением причины.

### 2026-07-29 21:25:26

- Перенесена функциональность профиля с устаревшего `AppConfig` на новую сущность `AppSettings` в `src/entities/config/app-settings`.
- Добавлен runtime-generated UI настроек по definitions с динамическими namespaces в сайдбаре профиля.
- Обновлены маршруты профиля, reducer store и тесты навигации под `/profile/app-settings`.

### 2026-07-29 23:51:38

- Доработаны поля `app-settings` под новый контракт `definition.value_type`: добавлен разбор JSON Schema для enum, Literal и Union, выпадающие списки для конечных наборов значений и корректная сериализация исходных значений в payload.

### 2026-08-05 13:32:47

- Разделены входящие и проектные переменные в редакторах SQL, шаблонов и Python: для них используются пространства имён `input_variables` и `project_variables`.
- Добавлено контекстное автодополнение Monaco, которое после имени пространства показывает только переменные соответствующей группы.
- Сохранена совместимость существующих SQL-шаблонов с неквалифицированными ссылками и добавлены тесты группировки, диагностики и автодополнения.

### 2026-08-05 14:08:43

- В редактор ноды `ExecuteProject` добавлены настройки обработки неразрешённых и системных переменных с backend-совместимыми значениями и значениями по умолчанию.

### 2026-08-10 13:20:12

- Добавлено modal-расширение ноды `SchemaPolicy` с синхронизацией политик по входному `TableSchema`, настройкой действий для колонок и типизированным вводом значений заполнения.
- Добавлены предупреждения для пустой или изменившейся схемы, возможность открыть редактор до получения metadata, регистрация расширения и тесты редактора и преобразования настроек.

### 2026-08-10 14:03:38

- В редактор `SchemaPolicy` добавлены массовые операции для политик `Если отсутствует` и `Несовпадение типа` с отображением общего или смешанного состояния колонок.
- Добавлен компонентный тест массового применения обеих политик ко всем колонкам.

### 2026-08-12 12:52:24

- В `NodeModalStepperRenderer` добавлено прокидывание идентификатора текущего проекта в контекст `loadingCondition`.
- Добавлен тест передачи `projectID` в условие загрузки шага.

### 2026-08-12 13:23:43

- В базовый контракт `NodeModalExtensionProps` добавлен `projectID`, который передается во все редакторы модальных расширений.

### 2026-08-19 16:40:00

- В `HTTPRequest` JSON body теперь поддерживает объекты и массивы; обновлены подсказки и сброс payload для GET.
- `JSONNodeInput` получил раздельные `inputVariables`/`projectVariables`, JSON-массивы переменных сохраняются без оборачивания в `{ items }`, а `SCHEMA` inputs валидируются по JSON Schema через AJV с сохранением поддержки expressions. Добавлены regression-тесты.

### 2026-08-19 17:07:00

- В общей `SCHEMA`-валидации добавлен безопасный fallback: некорректная JSON Schema от Backend (например, с неразрешимым `$ref`) больше не роняет сохранение всей формы через `_general`.
- Добавлен regression-тест с `MissingRefError` для auth-схемы и JSON payload-массивом с UUID; валидный payload сохраняется, а окончательная проверка поврежденной схемы остается на Backend runtime.

### 2026-08-19 23:22:00

- Исправлена инициализация Project Editor: автоматическая metadata-задача теперь запускается только после установления WebSocket-соединения, чтобы live-логи Task Worker не терялись до подключения UI.
- Добавлено явное отключение WebSocket при размонтировании редактора и regression-тест ожидания соединения перед запуском начальной metadata-задачи.

### 2026-08-25 18:38:30

- Редактор `SaveParquet` получил явные Simple/Advanced semantics: expression для `mode` считается потенциально Advanced, а переход из Simple автоматически нормализует path и включает collision-safe `<increment>.parquet` naming.
- Добавлена frontend-валидация небезопасных filename templates для append/row-cap/Hive partitioning, нормализация trailing separators и component/helper regression-тесты.
- Draft `compatibility_mode` при открытии всегда переводится в `new`, при этом предупреждение показывается только для persisted `legacy`; отдельный API update при открытии не выполняется.

### 2026-08-25 20:23:29

- В `SaveParquet` переход Advanced → Simple теперь блокируется не только для literal `append`, но и для expression в `mode`, чтобы попытка переключения не очищала `filename_template`, `row_cap` и `partition_on`.
- Simple option получил визуальное disabled-состояние и объяснение причины, а Path в expression-mode показывает отдельные подсказки о file semantics для Simple и directory semantics для Advanced.
- Добавлены regression-тесты сохранения Advanced-настроек, Advanced expression Path hint и disabled mode option общего file-storage path control.

### 2026-08-26 10:39:00

- Исправлена hydration legacy `SaveParquet`: если после перевода `compatibility_mode` в `new` конфигурация становится Advanced, literal path нормализуется из `reports/orders.parquet` в directory path `reports/orders`, а отсутствующий template получает `<increment>.parquet`.
- Expression path при legacy hydration не переписывается автоматически, при этом сохраняется существующий legacy warning; добавлены regressions для `row_cap`, `append`, `partition_on`, готового Advanced template и expression path.

### 2026-09-02 13:35:19

- Подготовлен frontend-репозиторий к публикации в Open Source: тестовые credentials удалены из `AGENTS.md` и `CLAUDE.md`, вместо них задокументирована локальная передача учетных данных через переменные окружения; `.dockerignore` исключает `.env`, private Git metadata и локальные runtime/cache каталоги из Docker build context.
- Добавлены `LICENSE` и `COPYING`, синхронизированные с DVT backend: GNU AGPLv3 и DVT Extension Exception.
- Полностью заменен устаревший README от B24 Connector на актуальный `DVT Frontend` README с запуском, конфигурацией, сборкой, тестами, генерацией Gateway API client, архитектурой, Extensions, Docker и лицензированием.
- Проверка: tracked-файлы больше не содержат прежние тестовые credentials и legacy B24/private GitLab ссылки; `npm run build` успешно завершил Vite production build. Полный `npm run test:run` выявил существующие несвязанные падения и не завершился самостоятельно; `npm run lint` также падает на существующей базе (864 problems: 221 errors, 643 warnings).

### 2026-09-03 13:17:22

- Обновлен canonical GitHub URL frontend-репозитория на `https://github.com/Denvic-Tech/dvt-ui` перед публичной миграцией.

### 2026-09-07 22:22:00

- Исправлено повторное открытие `Read Table DB V3`: асинхронная загрузка или временная неактуальность metadata больше не удаляет сохранённые `partition_col`, `partition_grouping`, `npartitions` и `max_rows_per_partition`.
- Проверка сохранённой колонки сегментации перенесена в валидацию: после загрузки достоверной схемы отсутствующая колонка показывается как ошибка вместо скрытого изменения конфигурации.
- Колонка сегментации теперь выбирается из полного набора колонок таблицы независимо от output-selection; несовместимая grouping-конфигурация очищается только после явного выбора пользователем другой колонки.
- Добавлены regression-тесты для lazy table metadata lifecycle, stale connection metadata и валидации отсутствующей сохранённой колонки сегментации.

### 2026-09-08 12:45:00

- Исправлено повторное открытие `GroupBy + Aggregation`: editor больше не записывает пустые default-значения в draft до гидратации сохранённых `inputValues`, поэтому `group_by_columns`, `source_cols`, `agg_funcs` и `new_cols` не исчезают при открытии модалки.
- Сохранённая функция агрегации остаётся видимой при временно неизвестной или изменившейся metadata, а SQL-редактор `Read Query DB V3` получил стабильную минимальную высоту.
- Добавлены regression-тесты hydration race и восстановления aggregation functions.

### 2026-09-10 23:13:30

- Добавлена офлайн-установка расширений из `.dvtx` и legacy `.zip`: загрузка файла, предварительная проверка совместимости и wheelhouse, подтверждение downgrade/reinstall и автономная установка без обязательной синхронизации с distributor.
- Gateway API client перегенерирован для новых endpoints preview/install пакета расширения; страница расширений теперь показывает локальный каталог даже при недоступном distributor.

### 2026-09-11 14:39:00

- Исправлена загрузка `.dvtx`/`.zip` из UI: multipart upload теперь отправляет `File` через `FormData` базового Gateway client и не попадает под ошибочную generated Zod-валидацию binary-поля как `string`; response validation сохранена.
- Добавлен regression-тест multipart body для `extensionsApi.previewPackage`.

### 2026-09-11 15:43:57

- В публичный frontend host расширений добавлен стандартный `NodeDefaultEditor`, чтобы внешние расширения могли безопасно дополнять обычный редактор ноды собственными панелями без копирования DVT UI-логики.
- Тип `ExtensionHost` синхронизирован с новым компонентом и существующим `PrimitiveNodeInput`.

### 2026-09-29 15:16:15

- Шаг «Таблица» расширения `write-df-to-db-v4` переведён с Accordion на колонки Миллера: база данных, схема (если поддерживается диалектом) и таблица. Списки остаются видимыми после выбора и прокручиваются независимо.
- Добавлены поиск с отложенным серверным запросом, виртуализация длинных списков, скелетоны загрузки, пустые состояния и плашки ошибок с повтором запроса, включая ошибки следующей страницы.
- Сохранены режим выражений и создание объектов; создание базы/схемы доступно из заголовка колонки, создание таблицы — из отдельной строки. Повторный выбор текущего объекта не сбрасывает настройки записи.
- Добавлены компонентные тесты выбора, зависимых состояний, создания, поиска, загрузки, ошибок и переключения выражений.
- Визуальная проверка отмечена как заблокированная в `design-qa.md`: административная политика встроенного браузера запрещает доступ к локальному приложению.

### 2026-09-30 13:32:40

- Обновлён генерируемый Gateway-клиент по актуальному OpenAPI с Arrow-метаданными и BINARY/LIST/STRUCT; дополнена карта иконок типов. Проверена production-сборка после npm ci из существующего lock-файла. Финальное отображение вложенных Kafka-данных относится к задаче 4.

### 2026-09-30 19:23:29

- Добавлено отображение binary/list/struct Arrow-схем и вложенных значений preview в таблицах; проверены unresolved/resolved переменные, обновлена штатная генерация Gateway-клиента и согласованы тесты с его значениями по умолчанию.

### 2026-09-30 22:34:16

- Исправлен selector KAFKA_CONNECTION_ID с фильтрацией только Kafka-подключений.
- Добавлен существующий JSONNodeInput в стандартный редактор JSON-входов, включая offsets Kafka; добавлены регрессии выбора и сохранённой привязки.
- Проверены сборка, 25 целевых UI-тестов, lint и браузерные состояния preview/метаданных/переменных.

### 2026-10-01 12:03:13

- JSON-редактор скрыт на канвасе GraphEditor и сохранён в настройках NodeDataModal. Добавлена регрессионная проверка режимов canvas/editor; 20 тестов и ESLint прошли.

### 2026-10-01 12:11:40

- Объединены дублирующиеся импорты react-icons/bs и react-icons/tb в src/shared/icons.ts для устранения ошибок import/no-duplicates, блокирующих pre-commit.

### 2026-10-01 16:14:11

- Добавлен общий редактор правил для восьми нод DataFrame: единое поле выбора имён и масок, независимые правила и настройки под аккордионом Дополнительно. Добавлены схема результата, вычисляемые колонки и привязки Series; удалён блок тестирования Regex. Проверены 9 UI-тестов, production-сборка и поведение редактора в браузере.

### 2026-10-01 17:24:34

- Редактор правил поддерживает контракт миграции 0063: сохранённую перезапись, явные имена результатов, единственную Series без привязки к имени и динамические входы. При редактировании поля снимается только соответствующая динамическая привязка. Проверены 12 UI-тестов, TypeScript, ESLint и production-сборка.

### 2026-10-08 15:21:34

- Скилл `dvt-node-extension-builder` перенесён из `.codex/skills` в `.claude/skills` для Claude Code: скопированы скрипты, шаблоны и справочник паттернов, `SKILL.md` адаптирован (пути к скриптам, `--output` в `tmp/`, указания по `BACKEND_PROJECT_PATH`, шаг проверки lint/build и записи в changelog). Codex-специфичный `agents/openai.yaml` не переносился; исходный `.codex/skills` оставлен без изменений.

### 2026-10-08 15:42:37

- Добавлена сущность `src/entities/data/data-catalog`: RTK Query API `dataCatalogApi` поверх gateway client (`/data-catalog/datasets` с курсорной пагинацией, детали датасета, использование), хелперы отображения статусов/локатора, `DatasetCard` и бейджи статусов. API зарегистрирован в `rootReducer` и `store`. Теги `Dataset`/`DatasetList` заложены под будущие мутации редактирования описаний.
- В сайдбар редактора проекта добавлена вкладка «Каталог данных» (`Sidebar/DataCatalog`): список карточек датасетов с фильтром по текущему `project_id`, серверный поиск из строки поиска сайдбара (debounce 300 мс), «Показать ещё».
- По клику на карточку открывается read-only модалка `DatasetDetailsModal` (запрос с `sync=true` при каждом открытии) с вкладками «Обзор», «Поля», «Использование»; результат синхронизации переносится в карточку списка.
- Добавлены тесты `presentation.test.ts` и `DataCatalogSection.test.tsx`; проверены TypeScript, ESLint, Prettier и Vitest (24 теста сайдбара).

### 2026-10-08 15:48:30

- Исправлено переключение вкладок в общем примитиве `Tabs` (`src/shared/ui/primitives/components/tabs.tsx`): `TabsTrigger` не пробрасывал в MUI `Tab` пропсы (`onChange`, `selected` и др.), которые инжектит MUI `Tabs`, из-за чего клик по вкладке не работал (в т.ч. в модалке датасета каталога данных). Добавлен регрессионный тест переключения вкладок в `DataCatalogSection.test.tsx`.

### 2026-10-08 17:53:03

- Реализован поиск проектов по источнику на странице проектов (`src/features/projects/users-projects`) по макету «Поиск по источнику - финал» из Claude Design.
- В дропдаун поиска `ProjectsSearch` добавлен второй пункт «Найти проекты по источнику «…»» (Data Catalog) под пунктом глобального поиска.
- Добавлена модалка `ProjectsSourceSearchDialog` (+ `.styles.ts`): слева таблицы из `GET /data-catalog/datasets?query=…` (debounce 400 мс, статусы «Ввод…»/«Ищем…», скелетоны, подсветка совпадения, «Показать ещё» по курсору), справа проекты выбранной таблицы из `GET /data-catalog/datasets/{id}/usage`, сгруппированные по `project_id`; клик по проекту открывает редактор. Состояния: таблица не выбрана, загрузка usage, не используется, ошибка с повтором.
- Модалка подключена в `UsersProjects.tsx`; используется существующий `dataCatalogApi` (`useSearchDatasetsInfiniteQuery`, `useGetDatasetUsageQuery`).

### 2026-10-08 18:05:00

- Исправлен перенос пути таблицы в модалке `ProjectsSourceSearchDialog`: строка `database.schema.` + имя таблицы теперь flex-строка в одну линию (сначала сжимается namespace, затем имя, оба с многоточием); классы переименованы в `dataset-namespace`/`dataset-table`, чтобы исключить конфликт с внешними стилями.

### 2026-10-12 18:28:00

- Адаптация к обновлённому gatewayClient: `DatasetLocatorSchema` теперь `{ kind, location, parts }` вместо плоских `dialect/host/port/database/schema/table`, а фильтр поиска датасетов `dialect` заменён на `kind`. Из-за этого поиск по источнику падал с `Cannot read properties of undefined (reading 'trim')` в `normalizeDatasetDialect`.
- В `entities/data/data-catalog` добавлены `getDatasetLocatorParts` (безопасное чтение `locator.parts` с приведением типов, `table` по умолчанию — `locator.location`), `getDatasetDialect`, `getDatasetName` и тип `DatasetLocatorParts`; `normalizeDatasetDialect` принимает `null`, `getDatasetHostLabel` возвращает `null` без хоста. `SearchDatasetsArg.dialect` → `kind`.
- Обновлены потребители: `ProjectsSourceSearchDialog`, `DatasetCard`, сайдбар `DataCatalogSection`, `DatasetDetailsModal`, `DatasetOverviewTab` (добавлены поля «Вид источника» и «Расположение»). Обновлены фикстуры тестов, добавлены тесты разбора `parts`; TypeScript, ESLint, Prettier и Vitest (9 тестов) проходят.

### 2026-10-13 16:41:36

- Вкладка «Каталог данных» временно скрыта из рейла сайдбара редактора проекта: добавлен набор `hiddenCategoryKeys` в `Sidebar/items.tsx`, который исключает `dataCatalog` из `visibleCategoryItems`. Код вкладки, модалки и сущности `data-catalog` сохранён; для включения достаточно убрать ключ из набора.

### 2026-10-13 10:00:00

- Визуальные правки поиска по источнику: в дропдауне поиска проектов убрана подпись «Поиск по таблицам Data Catalog»; в модалке `ProjectsSourceSearchDialog` убран зелёный чип «Data Catalog» в шапке (удалены неиспользуемые стили `SearchCtaBody`, `SearchCtaSubtext`, `CatalogBadge`).
- В карточках списка «Используется в проектах» под названием проекта выводится «Используется в N ноде/нодах» — число уникальных `node_id` из ответа usage для этого проекта.

### 2026-10-13 10:10:00

- В `ProjectsSearch` изменён placeholder локального поиска проектов: «Поиск по названию или источнику...».

### 2026-10-02 17:11:24

- `KAFKA_CONNECTION` сохранён как полноценный metadata-required connection type; добавлена регрессия для connection handle и обязательного ожидания upstream metadata.

### 2026-10-02 21:24:00

- После неудачной установки локального расширения UI инвалидирует одноразовый package preview, чтобы повторная попытка не отправляла уже удалённый `package_id` и не маскировала исходную ошибку вторичным 404. Добавлена регрессионная проверка этого сценария.

### 2026-11-09 14:04:42

- На странице расширений добавлены фоновое обновление каталога, фильтры, выбор stable и RC, скачивание пакетов и подтверждение понижения версии или переустановки. Локальная перезагрузка доступна при сбое Distributor.

### 2026-11-09 21:23:05

- Перенесена ветка каталога расширений на `dev`. Оболочка профиля `PageLayout` и панель действий из `dev` совмещены с фильтрами каталога, выбором версий, скачиванием и подтверждениями установки.

### 2026-11-09 21:37:09

- В меню версий расширений выровнены колонки версии, канала и комментария. При несовместимости показаны фактические и требуемые параметры DVT или платформы. Проверены выравнивание и перенос текста в Chrome на широком и узком экране.

### 2026-11-19 18:58:50

- В настройки проекта (сайдбар редактора, секция «Производительность») добавлено поле «Метод shuffle» (`shuffle_method`: «По умолчанию» / `disk` / `tasks`), сохраняется через `PATCH /api/projects/{id}`; «По умолчанию» отправляет `null`. Добавлены подсказка о выигрыше `tasks` в скорости и предупреждение о лимите памяти воркера при выборе `tasks`.
- `updateProjectSettings` в `useProjects` принимает объект настроек `ProjectSettingsUpdate` вместо позиционных аргументов; из сущности `projects` экспортированы типы `ProjectSettingsUpdate` и `ProjectShuffleMethod`. Экспорты `entities/project/projects/index.ts` отсортированы по правилу ESLint.

### 2026-11-19 19:04:33

- Поле «Количество потоков» в настройках проекта стало необязательным: пустое значение сохраняется как `workers_count: null`, вместо 0 показывается плейсхолдер «По умолчанию», ошибка «Поле обязательно» больше не выводится. Тип `ProjectSettingsUpdate.workers_count` расширен до `number | null`.

### 2026-11-16 23:44:27

- Добавлены привязка первичной настройки к установке и ошибки полей формы первого администратора.
- В профиль суперадминистратора добавлены выбор закреплённого релиза, план, подтверждение применения и история обновления с независимой ссылкой на мастер.

### 2026-11-19 21:21:01

- Ожидаемый ответ 401 во время первичной настройки сохраняет страницу и одноразовую ссылку на `/setup`. Добавлена регрессионная проверка маршрута настройки и штатного перенаправления с закрытого маршрута.

### 2026-12-07 15:12:31

- Добавлена поддержка Iceberg-подключений в редакторе графа: нода `Iceberg Connection` показывает выбор сохранённых подключений типа `iceberg`, у нод появились порты `ICEBERG_CONNECTION` с цветом и значком. Клиент `gatewayClient` перегенерирован по OpenAPI Gateway с типами Iceberg. Добавлены тесты выбора подключения и порта.

### 2026-12-11 14:08:00

- Обновлён сгенерированный `gatewayClient` под контракт Master Forms и привязки переноса проектов.
- Добавлена сущность `entities/master-form` (RTK Query API, классификация изменений схемы, клиентская валидация ячеек и составных уникальных ключей, вставка прямоугольных диапазонов TSV из буфера обмена и состояние построчного редактирования с оптимистичным контролем конкурентности).
- Реализованы раздел `/master-forms` (каталог, создание и клонирование структуры форм, блокировка удаления при использовании в пайплайнах) и рабочая область `/master-forms/:formId` с вкладками «Данные» (табличный редактор, `Ctrl+V` из Excel, переупорядочивание строк, экспорт и пошаговый импорт `.xlsx` с исправлением ошибок пачки), «Поля» и «Версии» (управление тегами и восстановление структуры).
- Добавлены навигация в `MenuAppBar` и `HomeDashboard`, модальное расширение ноды `ReadMasterForm` и сопоставление мастер-форм в мастере импорта проектов.

### 2026-12-14 03:52:42

- При переносе `dev-master-forms` на `origin/dev` сохранены настройки MCP, цвета портов Iceberg и подпись этапа установки из `dev`. Типы и схемы валидации мастер-форм в `gatewayClient` сверены с OpenAPI обновлённого Gateway.

### 2026-12-14 04:55:52

- Обновлены клиент Gateway и мастер создания форм вручную или по файлу Excel. В мастере и на вкладке «Поля» доступен единый табличный редактор структуры с настройкой правил. Добавлены методы для сеанса редактирования и личных черновиков.

### 2026-12-14 05:12:41

- Обновлены каталог и карточка мастер-форм. Добавлены фильтры, вкладка «Где используется», режим просмотра для других редакторов и предупреждение о несохранённых данных.

### 2026-12-14 05:19:45

- Добавлена виртуальная таблица с выделением диапазонов, вводом с клавиатуры, заполнением, отменой и повтором, поиском и заменой, фильтрами, сортировкой и итогами по видимым строкам. Реализованы сохранение личного черновика при ошибках и проверка изменений перед импортом Excel.

### 2026-12-14 05:54:13

- Выровнена ширина мастер-форм по панели приложения и убрана ссылка на мастер-формы в шапке. Поля можно перемещать мышью и с клавиатуры, в списке типов появились значки, признаки обязательности и ключа перенесены в правила. Сообщение и тег версии размещены над таблицей. Справа от заданных полей на вкладке данных добавлены недоступные ячейки.

### 2026-12-14 05:54:35

- Окно «Чтение мастер-формы» разделено на настройки и предпросмотр схемы с первыми 100 строками выбранной версии. Добавлены индикация загрузки и повтор запроса после ошибки. Обновлён клиент Gateway и разделён кэш полной таблицы и предпросмотра.

### 2026-12-15 16:00:07

- Добавлены категория и выбор подключения 1С OData, проверка совместимости портов, подсказки для недоступного расширения и обновление каталога и палитры после установки. Обновлён SDK Gateway и добавлены тесты интерфейса.

### 2026-12-16 18:29:53

- Добавлен тип «1С Экстрактор (Web)» в каталог и выбор подключения 1С. Обновлены подсказки для проверки и редактирования, клиент Gateway и тесты выбора подключения.

### 2026-12-17 14:45:18

- Для перехода с OData на Web в редакторе 1С добавлен выбор существующих узлов подключений 1С и SQL. При сохранении настройки и выбранные связи обновляются вместе на графе и в очереди синхронизации. Добавлены проверки отмены, устаревших подключений и сохранения сопоставления полей.

### 2026-12-17 15:19:00

- Исправлен бесконечный цикл обновления в редакторе SchemaPolicy. При смене или временной потере метаданных настройки колонок сохраняются до явной синхронизации.
- Обновлены проверки редакторов нод, графа, документации и API расширений. Для стабильного запуска тестов с jsdom в Windows на машинах с 12 и более логическими процессорами число параллельных воркеров Vitest ограничено шестью.

### 2026-12-14 10:26:16

- Настройки экземпляра перенесены в главное меню для суперадминистратора. Сохранены старые ссылки, добавлены поиск по описаниям, защита черновиков, отмена отдельных правок и история без значений секретов.
- Добавлены привязки прокси к нескольким IP и портам, число и лимиты воркеров, правила защиты памяти и максимальная длительность задачи. Перед применением можно проверить изменения и отдельно подтвердить доступ через новый адрес. Обновлён клиент Gateway.

### 2026-12-14 10:29:33

- Исправлено объединение стилей полей ввода при подсветке изменённых настроек. Добавлен тест на порядок стилей, в Chromium проверены редактирование, просмотр изменений и отправка формы.

### 2026-12-25 06:04:26

- Добавлена проверка прав из Gateway для маршрутов, навигации, виджетов, фоновых запросов и выбора ролей. При смене сеанса сбрасываются данные пользователя. Обновлены клиент API и тесты.

### 2026-12-28 02:09:39

- Добавлена роль Master Forms only. После входа доступны только мастер-формы и выход из системы. Скрыты сведения о проектах и ссылки на них. Обновлены клиент Gateway и тесты навигации, смены сеанса и редактирования форм.

### 2026-12-29 12:03:20

- Добавлены часовые пояса установки, личного профиля и расписания. Исправлено изменение минут еженедельного запуска. Для новых правил показаны ближайшие запуски, переходы времени и состояние планировщика. Сохранена работа со старым Gateway.
- Обновлены клиент Gateway, отображение событий, сроков токенов и данных таблиц. Добавлены проверка времени повторных попыток, восстановление расписания после импорта и выбор правил обработки дат в ETL и мастер-формах.
- Пройдены 1237 тестов Vitest и сборка. В Chromium проверены запросы старого клиента API и сохранение расписания через Gateway в PostgreSQL.

### 2026-12-29 12:35:49

- Исправлены сохранение расписаний со старым Gateway, обработка устаревшего прогноза и потерянного ответа, а также повторное подтверждение расписания при импорте. Изменение задержки повтора сохраняет остальные параметры.
- Обновлено отображение времени при смене пояса. Срок действия токена рассчитывается по календарю выбранного пояса. В журналах и предпросмотре данных сохранены доли секунды, в фильтре разделены локальные значения и моменты времени.
- Пройдены сборка и 1259 тестов Vitest. В Chromium проверены переход между часовыми поясами, отмена и сохранение перевода расписания из UTC, а также настройка пояса в узком окне мастер-форм.

### 2026-12-22 04:15:24

- Ветка `dev-kanslea` перебазирована на `dev`. В `extensionRegistry.ts` и модальном окне ноды объединены параметры окна расширений (`modals`: раскладка и размер) и переподключение связей из `dev`; обе возможности сохранены.

### 2026-12-22 04:26:38

- Удалён неиспользуемый хук `useExtensionPresentation`: он обращался к отсутствующему полю `presentations` и ломал проверку типов при сборке. Раскладку и размер окна расширений задаёт `useExtensionModalOptions`.

### 2026-12-22 18:27:51

- В форме подключения 1С обновлены подсказки для OData и Web. Предварительное согласование адреса публикации больше не требуется.

### 2026-12-23 16:54:33

- Редакторы расширений могут выбирать SQL-подключение из каталога и открывать штатную форму создания. Форма принимает доступные несекретные параметры, позволяет исправить их и возвращает идентификатор после создания.
- Для скрытого поля `sql_connection_id` типа `DB_CONNECTION_ID` карточка расширения показывает название SQL-подключения из уже загруженного каталога. Отрисовка не запрашивает данные с сервера.
- Во время создания SQL-подключения Ctrl+S и Cmd+S не сохраняют родительскую ноду. При смене сессии список подключений очищается, поздние ответы предыдущей сессии игнорируются.

### 2026-12-25 08:30:50

- Редакторам расширений доступны список SQL-подключений без реквизитов (`sqlConnections.useConnections`) и штатная форма создания отдельным окном (`sqlConnections.CreateDialog`). Расширение может показать их в своём списке. Готовый `sqlConnections.Picker` сохранён и использует тот же источник данных.
- Проверка: `npx vitest run src/app/extensions`, проверка типов, ESLint.

### 2026-12-28 19:00:32

- В списке SQL-подключений для редакторов расширений добавлены подсказки до первого выбора. Список учитывает доступные параметры СУБД, базы и схемы. Одноимённые записи различаются по короткому ID и дате изменения. Выбор остаётся за пользователем.
- Поиск по известным параметрам использует только разрешённые поля загруженного каталога. Ошибки загрузки списка и описаний типов обрабатываются отдельно от ошибок проверки и создания подключения.

### 2026-12-29 03:00:14

- Ветка `dev-kanslea` перебазирована на `dev-frank`. В `sqlConnections.tsx` объединены подсказки о совпадениях в готовом списке и доступ редакторов к списку и форме создания. Загрузку и ошибки каталога для обоих обслуживает один хук `useSqlCatalog`.

### 2026-12-29 04:58:00

- Список `sqlConnections.useConnections` для редакторов расширений дополнен датой изменения и публичным адресом подключения: сервер, порт, база и схема. Расширение может само показать подходящие подключения первыми. Реквизиты и строки подключения по-прежнему не передаются, неизвестное поле приходит пустым.
- Проверка: `npx vitest run src/app/extensions src/entities/data/db-connection`, проверка типов, ESLint.

### 2026-12-29 06:40:00

- Страница `/settings` заменена окном настроек `src/widgets/settings-modal`. Оно открывается поверх любой страницы по адресу с `#settings/<раздел>[/<поле>]`, переживает перезагрузку и закрывается кнопкой «Назад». Открыть его из кода можно через `useSettingsLink` и `useSettingsModal` из `src/shared/lib/settings-modal`. Пункт «Настройки» добавлен в меню пользователя.
- Прежние ссылки `/settings/...` открывают нужный раздел окна. «Выполнение и ресурсы» разделено на «Правила выполнения» и «Воркеры».
- Разделы переделаны по новому дизайну. Дополнительные адреса и сети добавляются в отдельном окне, история сгруппирована по дням. При закрытии с несохранёнными изменениями окно спрашивает подтверждение. Общие элементы вынесены в `src/shared/ui/settings-layout`.
- Исправлена бесконечная перерисовка страницы проектов, когда список не загружен: она блокировала переходы по ссылкам.
- Файл `src/widgets/profile/system-update-panel/ui/styles.ts` больше не используется, его можно удалить.

### 2026-12-29 07:00:00

- В окне настроек поле, к которому ведёт поиск, ссылка или история, подсвечивается мягкой скруглённой областью. Подсветка держится около двух секунд и плавно исчезает. В блоке учётной записи DCC подсвечивается только нужное поле.

### 2026-12-29 07:10:00

- В меню окна настроек уменьшены вертикальные отступы под поиском и вокруг разделителей.

### 2026-12-30 13:21:07

- При переносе `dev-frank` на `dev` отмена запросов к каталогу подключений включена в общий сброс сеанса. Для нового окна настроек и прежних ссылок сохранены проверка права `system`, выбор часового пояса DVT, группировка истории по местным дням и отсчёт по времени сервера. Добавлены проверки прав, переходов после входа и выбора часового пояса.
