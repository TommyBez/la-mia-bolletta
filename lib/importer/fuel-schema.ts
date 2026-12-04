import { z } from "zod";
import { fuels } from "./fuel";

export const fuelSchema = z.enum(fuels);
