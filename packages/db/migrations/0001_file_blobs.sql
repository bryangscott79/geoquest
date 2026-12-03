CREATE TABLE "file_blobs" (
	"ref" text PRIMARY KEY NOT NULL,
	"bytes" "bytea" NOT NULL,
	"mime" text,
	"size" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
