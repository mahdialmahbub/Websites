"use client";

import React from "react";
import { Input } from "../Input";
import Checkbox from "../Checkbox";
import { Textarea } from "../Textarea";
import AiEnhanceButton from "./AiEnhanceButton";
import EntryList from "./EntryList";
import { useSection } from "./useSection";
import { LIMITS } from "@/resume/validation";
import DateInput from "./DateInput";

const L = LIMITS.education;

const Education = () => {
  const {
    value: items,
    dispatch,
    actions,
    field,
    errors,
    sectionError,
  } = useSection("education");
  const { updateItem } = actions;

  return (
    <EntryList
      section="education"
      items={items}
      max={L.max}
      dispatch={dispatch}
      errors={errors}
      sectionError={sectionError}
      renderEntry={(item) => {
        const setValue = (key) => (value) =>
          dispatch(
            updateItem({
              section: "education",
              id: item.id,
              field: key,
              value,
            }),
          );
        const set = (key) => (event) => setValue(key)(event.target.value);
        const f = (key) => field(`${item.id}.${key}`);
        return (
          <>
            <Input
              label="Institution Name"
              placeholder="e.g. University of Dhaka"
              requiredLabel
              maxLength={L.institutionName}
              value={item.institutionName}
              onChange={set("institutionName")}
              {...f("institutionName")}
            />
            <Input
              label="Degree / Qualification"
              placeholder="e.g. Bachelor of Science in Computer Science"
              maxLength={L.degree}
              value={item.degree}
              onChange={set("degree")}
              {...f("degree")}
            />
            <Input
              label="Field of Study"
              placeholder="e.g. Computer Science & Engineering"
              maxLength={L.fieldOfStudy}
              value={item.fieldOfStudy}
              onChange={set("fieldOfStudy")}
              {...f("fieldOfStudy")}
            />
            <div className="flex max-sm:flex-col gap-space-4 *:flex-1">
              <div>
                <DateInput
                  label="Start Date"
                  precision="month"
                  value={item.startDate}
                  onChange={setValue("startDate")}
                  {...f("startDate")}
                />
                <div className="flex items-center gap-space-0 mt-space-4">
                  <Checkbox
                    label="Currently Studying Here"
                    checked={item.currentlyStudying}
                    onChange={(event) =>
                      setValue("currentlyStudying")(event.target.checked)
                    }
                  />
                </div>
              </div>
              <DateInput
                label="End Date / Graduate"
                precision="month"
                disabled={item.currentlyStudying}
                min={item.startDate || undefined}
                value={item.currentlyStudying ? "" : item.endDate}
                onChange={setValue("endDate")}
                {...f("endDate")}
              />
            </div>
            <Input
              label="GPA / CGPA"
              placeholder="e.g. 4.00"
              maxLength={L.gpa}
              value={item.gpa}
              onChange={set("gpa")}
              {...f("gpa")}
            />
            <div className="flex flex-col items-end gap-space-2">
              <Textarea
                label="Description"
                placeholder={
                  "Relevant coursework, academic achievements, or activities ..."
                }
                maxLength={L.description}
                value={item.description}
                onChange={set("description")}
                {...f("description")}
              />
              <AiEnhanceButton
                section="education"
                itemId={item.id}
                field="description"
              />
            </div>
          </>
        );
      }}
    />
  );
};

export default Education;
