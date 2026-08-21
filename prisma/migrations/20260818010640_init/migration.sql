-- CreateTable
CREATE TABLE "Run" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "targetUrl" TEXT NOT NULL,
    "srsText" TEXT NOT NULL,
    "domSnapshot" TEXT NOT NULL,
    "requirements" TEXT NOT NULL,
    "initialTestCases" TEXT NOT NULL,
    "refinedTestCases" TEXT NOT NULL,
    "metricsInitial" TEXT NOT NULL,
    "metricsRefined" TEXT NOT NULL,
    "llmModel" TEXT NOT NULL,
    "notes" TEXT,
    "filterConfig" TEXT NOT NULL
);
