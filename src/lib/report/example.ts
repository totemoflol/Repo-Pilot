import data from "@/data/example-report.json";
import { reportSchema } from "./schema";

/** A real scan of an invented repository, written by `npm run example`. Always label it as an example. */
export const exampleReport = reportSchema.parse(data);
