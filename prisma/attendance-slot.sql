CREATE TABLE "AttendanceSlot" (
  id SERIAL PRIMARY KEY,
  day varchar(10) NOT NULL,
  time varchar(5) NOT NULL,
  "guildId" integer NOT NULL REFERENCES "Guild"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "categoryId" integer NOT NULL REFERENCES "AttendanceCategory"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "weekId" integer NOT NULL REFERENCES "Week"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  "sessionId" integer UNIQUE REFERENCES "AttendanceSession"(id) ON DELETE SET NULL ON UPDATE CASCADE,
  version integer NOT NULL DEFAULT 1,
  UNIQUE(day,time,"guildId","categoryId")
)
