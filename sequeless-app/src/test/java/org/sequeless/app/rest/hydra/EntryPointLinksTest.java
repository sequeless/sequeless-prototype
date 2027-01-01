package org.sequeless.app.rest.hydra;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.sequeless.app.rest.TypeResponseMapper;
import org.sequeless.app.rest.hydra.EntryPointLinks.OperationLink;
import org.sequeless.app.rest.hydra.EntryPointLinks.Status;
import org.sequeless.app.rest.hydra.EntryPointLinks.Verb;
import org.sequeless.app.rest.jsonld.IriTemplate;
import org.sequeless.app.rest.jsonld.JsonLdDecorator;
import org.sequeless.app.rest.jsonld.JsonLdIris;
import org.sequeless.ontology.automation.api.Action;
import org.sequeless.ontology.automation.api.Automation;
import org.sequeless.ontology.automation.api.CreateObjectAction;
import org.sequeless.ontology.automation.api.LogAction;
import org.sequeless.ontology.automation.api.SetPropertyAction;
import org.sequeless.ontology.automation.api.TransitionRef;
import org.sequeless.ontology.automation.api.WebhookAction;
import org.sequeless.ontology.behaviour.api.State;
import org.sequeless.ontology.behaviour.api.StateMachineDefinition;
import org.sequeless.ontology.behaviour.api.TimerTrigger;
import org.sequeless.ontology.behaviour.api.Transition;
import org.sequeless.ontology.behaviour.api.TriggerSpec;
import org.sequeless.ontology.behaviour.api.UserActionTrigger;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;

/** Unit-tests {@link EntryPointLinks} against hand-built schema and state machine records. */
class EntryPointLinksTest {

    private static final String NS = "https://sequeless.org/vocab/sq";
    private static final String PROJECT_IRI = NS + "#Project";
    private static final JsonLdIris API = new JsonLdIris("", "", "/api");
    private static final String STATE_OPEN = NS + "#open";
    private static final String STATE_DONE = NS + "#done";
    private static final TriggerSpec TIMER = new TimerTrigger(Duration.ofMinutes(5));
    private static final TriggerSpec USER_ACTION = new UserActionTrigger();

    @Test
    void projectGetsBrowseReadAddEditDeleteAndFireInOrder() {
        List<OperationLink> links = linksOf(schema(type(PROJECT_IRI, false)), API, machineWith(PROJECT_IRI, hold()));

        assertThat(names(links))
                .containsExactly(
                        "Project.browse",
                        "Project.read",
                        "Project.add",
                        "Project.edit",
                        "Project.delete",
                        "Project.fire.hold");
    }

    @Test
    void methodsTemplatesExpectsAndReturnsOfEachVerb() {
        List<OperationLink> links = linksOf(schema(type(PROJECT_IRI, false)), API, machineWith(PROJECT_IRI, hold()));

        assertThat(links)
                .extracting(OperationLink::method)
                .containsExactly("GET", "GET", "POST", "PUT", "DELETE", "POST");
        assertThat(links)
                .extracting(link -> link.iriTemplate().template())
                .containsExactly(
                        "/api/objects/Project{?q,filter,sort,page,size,expand,facets}",
                        "/api/objects/Project/{id}{?expand}",
                        "/api/objects/Project",
                        "/api/objects/Project/{id}",
                        "/api/objects/Project/{id}{?version}",
                        "/api/objects/Project/{id}/transitions/hold");
        assertThat(links)
                .extracting(OperationLink::expects)
                .containsExactly(
                        null, null, "api:Project.AddRequest", "api:Project.EditRequest", null, "api:FireRequest");
        assertThat(links)
                .extracting(OperationLink::returns)
                .containsExactly("hydra:Collection", PROJECT_IRI, PROJECT_IRI, PROJECT_IRI, null, PROJECT_IRI);
    }

    @Test
    void variablesAreRequiredOnlyWhereTheTemplateNeedsThem() {
        List<OperationLink> links = linksOf(schema(type(PROJECT_IRI, false)), API, machineWith(PROJECT_IRI, hold()));
        OperationLink browse = named(links, "Project.browse");
        OperationLink read = named(links, "Project.read");

        assertThat(browse.iriTemplate().variables())
                .extracting(IriTemplate.Variable::name)
                .containsExactly("q", "filter", "sort", "page", "size", "expand", "facets");
        assertThat(browse.iriTemplate().variables())
                .extracting(IriTemplate.Variable::required)
                .containsOnly(false);
        assertThat(browse.iriTemplate().variables().get(0).comment()).isEqualTo("Optional. Text to search for.");
        assertThat(read.iriTemplate().variables())
                .extracting(IriTemplate.Variable::name)
                .containsExactly("id", "expand");
        assertThat(read.iriTemplate().variables().get(0).required()).isTrue();
        assertThat(read.iriTemplate().variables().get(0).comment()).isEqualTo("The id of the Project.");
        assertThat(read.iriTemplate().variables().get(1).required()).isFalse();
        assertThat(named(links, "Project.add").iriTemplate().variables()).isEmpty();
        OperationLink delete = named(links, "Project.delete");
        assertThat(delete.iriTemplate().variables())
                .extracting(IriTemplate.Variable::name)
                .containsExactly("id", "version");
        assertThat(delete.iriTemplate().variables())
                .extracting(IriTemplate.Variable::required)
                .containsOnly(true);
        assertThat(delete.iriTemplate().variables().get(1).comment())
                .isEqualTo("The version of the Project that you read.");
        assertThat(delete.description())
                .contains("If it is stale, read the object again and confirm before you delete.");
        assertThat(named(links, "Project.fire.hold").iriTemplate().variables())
                .extracting(IriTemplate.Variable::name)
                .containsExactly("id");
    }

    @Test
    void browseTemplateTakesFacetsAsAnOptionalVariableWithItsComment() {
        OperationLink browse = named(linksOf(schema(type(PROJECT_IRI, false)), API, Map.of()), "Project.browse");
        IriTemplate.Variable facets = browse.iriTemplate().variables().get(6);

        assertThat(facets.name()).isEqualTo("facets");
        assertThat(facets.required()).isFalse();
        assertThat(facets.comment())
                .startsWith("Optional. Comma-separated property names")
                .contains("for example state");
    }

    @Test
    void browseLinkAndCollectionSearchAreOneTemplate() {
        JsonLdIris base = new JsonLdIris("https://h.example", "/ctx", "/api");
        List<OperationLink> links = linksOf(schema(type(PROJECT_IRI, false)), base, Map.of());

        Object browseLink = ApiDocumentationMapper.entryPoint("/api/entrypoint", "/api/doc", Optional.of(links))
                .get("api:Project.browse");
        Object search = JsonLdDecorator.linked(base)
                .page(Map.of("items", List.of()), "Project")
                .get("hydra:search");

        assertThat(search).isEqualTo(browseLink);
        assertThat(search).isEqualTo(IriTemplate.browse("Project", base).toJsonLd());
    }

    @Test
    void titlesAndDescriptionsUseTheLocalNameAndTheFixedWords() {
        String label = TypeResponseMapper.transitionLabel(hold());
        List<OperationLink> links = linksOf(schema(type(PROJECT_IRI, false)), API, machineWith(PROJECT_IRI, hold()));

        assertThat(links)
                .extracting(OperationLink::title)
                .containsExactly(
                        "Browse Project",
                        "Read a Project",
                        "Add a Project",
                        "Edit a Project",
                        "Delete a Project",
                        "Fire " + label + " on a Project");
        assertThat(links)
                .extracting(OperationLink::description)
                .containsExactly(
                        "Browse the Project.",
                        "Read the Project.",
                        "Add the Project.",
                        "Edit the Project. Replaces all of its properties. Send the version you read.",
                        "Delete the Project. Send the version you read. If it is stale, read the object again and"
                                + " confirm before you delete.",
                        "Fire " + label + " on the Project. Send the version you read.");
    }

    @Test
    void fireTitleUsesTheTransitionLabelWithAndWithoutALabel() {
        Transition unlabelled = hold();
        Transition labelled = transition("hold", USER_ACTION, Optional.empty(), Optional.of("Put on hold"));

        OperationLink withoutLabel = named(
                linksOf(schema(type(PROJECT_IRI, false)), API, machineWith(PROJECT_IRI, unlabelled)),
                "Project.fire.hold");
        OperationLink withLabel = named(
                linksOf(schema(type(PROJECT_IRI, false)), API, machineWith(PROJECT_IRI, labelled)),
                "Project.fire.hold");

        assertThat(withoutLabel.title())
                .isEqualTo("Fire " + TypeResponseMapper.transitionLabel(unlabelled) + " on a Project");
        assertThat(withLabel.title()).isEqualTo("Fire Put on hold on a Project");
        assertThat(TypeResponseMapper.transitionLabel(labelled)).isEqualTo("Put on hold");
    }

    @Test
    void guardMessageIsAppendedToTheFireDescription() {
        Transition guarded =
                transition("hold", USER_ACTION, Optional.of("Only an open project can be held."), Optional.empty());
        List<OperationLink> links = linksOf(schema(type(PROJECT_IRI, false)), API, machineWith(PROJECT_IRI, guarded));

        assertThat(named(links, "Project.fire.hold").description())
                .isEqualTo("Fire "
                        + TypeResponseMapper.transitionLabel(guarded)
                        + " on the Project. Only an open project can be held. Send the version you read.");
    }

    @Test
    void transitionWithAWebhookSaysSoInItsFireDescription() {
        Transition activate = transition(
                "activate",
                USER_ACTION,
                Optional.of("Project must have an owner before it can be activated"),
                Optional.empty());
        Automation automation = automationWith(
                PROJECT_IRI, activate, new WebhookAction("https://example.org/hook", "POST", Optional.empty()));

        List<OperationLink> links =
                linksOf(schema(type(PROJECT_IRI, false)), API, machineWith(PROJECT_IRI, activate), automation);

        assertThat(named(links, "Project.fire.activate").description())
                .isEqualTo("Fire " + TypeResponseMapper.transitionLabel(activate) + " on the Project."
                        + " This transition has an outbound action of kind webhook."
                        + " Project must have an owner before it can be activated. Send the version you read.");
    }

    @Test
    void actionsThatStayInsideTheApplicationAddNoOutboundSentence() {
        Transition hold = hold();
        Automation automation = automationWith(
                PROJECT_IRI,
                hold,
                new LogAction("held"),
                new CreateObjectAction(PROJECT_IRI, List.of()),
                new SetPropertyAction(NS + "#title", Optional.empty(), Optional.of("'held'")));

        List<OperationLink> links =
                linksOf(schema(type(PROJECT_IRI, false)), API, machineWith(PROJECT_IRI, hold), automation);

        assertThat(named(links, "Project.fire.hold").description())
                .isEqualTo("Fire " + TypeResponseMapper.transitionLabel(hold)
                        + " on the Project. Send the version you read.");
    }

    @Test
    void severalWebhooksNameTheirKindOnce() {
        Transition hold = hold();
        WebhookAction hook = new WebhookAction("https://example.org/hook", "POST", Optional.empty());
        Automation automation = automationWith(PROJECT_IRI, hold, hook, new LogAction("held"), hook);

        List<OperationLink> links =
                linksOf(schema(type(PROJECT_IRI, false)), API, machineWith(PROJECT_IRI, hold), automation);

        assertThat(named(links, "Project.fire.hold").description()).containsOnlyOnce("of kind webhook.");
    }

    @Test
    void abstractTypeHasNoAdd() {
        List<OperationLink> links = linksOf(schema(type(PROJECT_IRI, true)), API, Map.of());

        assertThat(names(links)).containsExactly("Project.browse", "Project.read", "Project.edit", "Project.delete");
    }

    @Test
    void typeWithoutStateMachineHasNoFireLink() {
        List<OperationLink> links = linksOf(schema(type(PROJECT_IRI, false)), API, Map.of());

        assertThat(names(links)).noneMatch(name -> name.contains(".fire."));
        assertThat(links).hasSize(5);
    }

    @Test
    void nonUserActionTransitionGetsNoFireLink() {
        Transition timed = transition("tick", TIMER, Optional.empty(), Optional.empty());
        List<OperationLink> links = linksOf(schema(type(PROJECT_IRI, false)), API, machineWith(PROJECT_IRI, timed));

        assertThat(names(links)).noneMatch(name -> name.contains(".fire."));
    }

    @Test
    void twoUserTransitionsGiveTwoFireLinksInOrder() {
        Transition hold = hold();
        Transition resume = transition("resume", USER_ACTION, Optional.empty(), Optional.empty());
        List<OperationLink> links =
                linksOf(schema(type(PROJECT_IRI, false)), API, machineWith(PROJECT_IRI, hold, resume));

        assertThat(names(links)).endsWith("Project.fire.hold", "Project.fire.resume");
        assertThat(named(links, "Project.fire.resume").iriTemplate().template())
                .isEqualTo("/api/objects/Project/{id}/transitions/resume");
    }

    @Test
    void oneNameFromTwoStatesGivesOneFireLinkThatNamesBothGuardsAndTheWebhook() {
        Transition fromOpen =
                transition("cancel", USER_ACTION, Optional.of("Only an owner can cancel"), Optional.empty());
        Transition fromDone = new Transition(
                "cancel",
                STATE_DONE,
                STATE_OPEN,
                USER_ACTION,
                Optional.empty(),
                Optional.of("A closed project cannot be cancelled."),
                Optional.empty());
        TransitionRef fromDoneRef = new TransitionRef(PROJECT_IRI + "#machine", STATE_DONE, "cancel");
        Automation automation = new Automation(
                new OntologyVersion(1),
                Map.of(fromDoneRef, List.of(new WebhookAction("https://example.org/hook", "POST", Optional.empty()))));

        List<OperationLink> links = linksOf(
                schema(type(PROJECT_IRI, false)), API, machineWith(PROJECT_IRI, fromOpen, fromDone), automation);

        assertThat(names(links)).containsOnlyOnce("Project.fire.cancel");
        assertThat(named(links, "Project.fire.cancel").description())
                .isEqualTo(
                        "Fire " + TypeResponseMapper.transitionLabel(fromOpen) + " on the Project."
                                + " This transition has an outbound action of kind webhook."
                                + " Only an owner can cancel. A closed project cannot be cancelled. Send the version you read.");
    }

    @Test
    void blankPrefixGivesRootRelativeTemplates() {
        List<OperationLink> links = linksOf(schema(type(PROJECT_IRI, false)), new JsonLdIris("", "", ""), Map.of());

        assertThat(named(links, "Project.read").iriTemplate().template()).isEqualTo("/objects/Project/{id}{?expand}");
    }

    @Test
    void contextPathIsPrependedToEveryTemplate() {
        List<OperationLink> links =
                linksOf(schema(type(PROJECT_IRI, false)), new JsonLdIris("", "/ctx", "/api"), Map.of());

        assertThat(named(links, "Project.edit").iriTemplate().template()).isEqualTo("/ctx/api/objects/Project/{id}");
    }

    @Test
    void absoluteBaseIriIsPrependedToEveryTemplate() {
        List<OperationLink> links = linksOf(
                schema(type(PROJECT_IRI, false)),
                new JsonLdIris("https://h.example", "/ctx", "/api"),
                machineWith(PROJECT_IRI, hold()));

        assertThat(links)
                .allMatch(
                        link -> link.iriTemplate().template().startsWith("https://h.example/ctx/api/objects/Project"));
        assertThat(named(links, "Project.browse").iriTemplate().template())
                .isEqualTo("https://h.example/ctx/api/objects/Project{?q,filter,sort,page,size,expand,facets}");
        assertThat(named(links, "Project.edit").iriTemplate().template())
                .isEqualTo("https://h.example/ctx/api/objects/Project/{id}");
        assertThat(named(links, "Project.fire.hold").iriTemplate().template())
                .isEqualTo("https://h.example/ctx/api/objects/Project/{id}/transitions/hold");
    }

    @Test
    void invalidTypeNameGetsNoOperations() {
        List<OperationLink> links = linksOf(schema(type(NS + "#9Lives", false)), API, Map.of());

        assertThat(links).isEmpty();
    }

    @Test
    void invalidTransitionNameGetsNoFireLink() {
        Transition bad = transition("bad name", USER_ACTION, Optional.empty(), Optional.empty());
        List<OperationLink> links = linksOf(schema(type(PROJECT_IRI, false)), API, machineWith(PROJECT_IRI, bad));

        assertThat(names(links)).noneMatch(name -> name.contains(".fire."));
        assertThat(links).hasSize(5);
    }

    @Test
    void everyVerbHasAStatusAndTheEditCodesArePinned() {
        List<OperationLink> links = linksOf(schema(type(PROJECT_IRI, false)), API, machineWith(PROJECT_IRI, hold()));

        for (Verb verb : Verb.values()) {
            OperationLink link = links.stream()
                    .filter(candidate -> candidate.verb() == verb)
                    .findFirst()
                    .orElseThrow();
            assertThat(link.possibleStatus()).as("status of %s", verb).isNotEmpty();
        }
        OperationLink edit = named(links, "Project.edit");
        assertThat(edit.possibleStatus()).extracting(Status::code).containsExactly(200, 400, 404, 409, 428);
        assertThat(edit.possibleStatus().get(3).title()).isEqualTo("The stored object is not at the expected version");
        assertThat(edit.possibleStatus().get(4).title())
                .isEqualTo("Neither a body version nor an If-Match header was supplied");
        assertThat(named(links, "Project.delete").possibleStatus())
                .extracting(Status::code)
                .containsExactly(204, 400, 404, 409, 428);
        OperationLink fire = named(links, "Project.fire.hold");
        assertThat(fire.possibleStatus().get(2).title())
                .isEqualTo("The stored object is not at the expected version, or the named transition is"
                        + " not available (no such transition, wrong current state, or its guard failed)");
    }

    @Test
    void localNameTakesTheTextAfterTheLastHashOrSlash() {
        assertThat(EntryPointLinks.localName("https://x.example/vocab#Project")).isEqualTo("Project");
        assertThat(EntryPointLinks.localName("https://x.example/vocab/Project")).isEqualTo("Project");
        assertThat(EntryPointLinks.localName("Project")).isEqualTo("Project");
    }

    @Test
    void wireNameRuleAcceptsOnlyTheDocumentedShape() {
        assertThat(EntryPointLinks.isWireName("Project")).isTrue();
        assertThat(EntryPointLinks.isWireName("a-b_c.d")).isTrue();
        assertThat(EntryPointLinks.isWireName("x9")).isTrue();
        assertThat(EntryPointLinks.isWireName("")).isFalse();
        assertThat(EntryPointLinks.isWireName("9x")).isFalse();
        assertThat(EntryPointLinks.isWireName("a b")).isFalse();
        assertThat(EntryPointLinks.isWireName("a/b")).isFalse();
        assertThat(EntryPointLinks.isWireName("-x")).isFalse();
    }

    @Test
    void entryPointLinksImportsNoFrameworkJacksonOrJena() throws IOException {
        String source = Files.readString(Path.of("src/main/java/org/sequeless/app/rest/hydra/EntryPointLinks.java"));

        assertThat(source)
                .doesNotContain("import org.springframework")
                .doesNotContain("import com.fasterxml")
                .doesNotContain("import org.apache.jena");
    }

    private static List<OperationLink> linksOf(
            Schema schema, JsonLdIris iris, Map<String, StateMachineDefinition> machines) {
        return linksOf(schema, iris, machines, new Automation(schema.ontologyVersion(), Map.of()));
    }

    private static List<OperationLink> linksOf(
            Schema schema, JsonLdIris iris, Map<String, StateMachineDefinition> machines, Automation automation) {
        return EntryPointLinks.links(
                schema, machineIri -> Optional.ofNullable(machines.get(machineIri)), automation, iris);
    }

    /** The Side effects of one transition of the type's state machine, keyed as the automation keys them. */
    private static Automation automationWith(String typeIri, Transition transition, Action... actions) {
        TransitionRef ref = new TransitionRef(typeIri + "#machine", transition.fromStateIri(), transition.name());
        return new Automation(new OntologyVersion(1), Map.of(ref, List.of(actions)));
    }

    private static List<String> names(List<OperationLink> links) {
        return links.stream().map(OperationLink::name).toList();
    }

    private static OperationLink named(List<OperationLink> links, String name) {
        return links.stream()
                .filter(link -> link.name().equals(name))
                .findFirst()
                .orElseThrow();
    }

    private static Schema schema(TypeDefinition... types) {
        return new Schema(new OntologyVersion(1), NS, Optional.empty(), Map.of("sq", NS), List.of(types));
    }

    private static TypeDefinition type(String iri, boolean isAbstract) {
        return new TypeDefinition(
                iri, EntryPointLinks.localName(iri), List.of(), List.of(), DisplayHints.none(), isAbstract);
    }

    private static Map<String, StateMachineDefinition> machineWith(String typeIri, Transition... transitions) {
        State open = new State(STATE_OPEN, "Open", 0);
        State done = new State(STATE_DONE, "Done", 1);
        StateMachineDefinition machine =
                new StateMachineDefinition(typeIri + "#machine", List.of(open, done), open, List.of(transitions));
        return Map.of(typeIri, machine);
    }

    private static Transition hold() {
        return transition("hold", USER_ACTION, Optional.empty(), Optional.empty());
    }

    private static Transition transition(
            String name, TriggerSpec trigger, Optional<String> guardMessage, Optional<String> label) {
        return new Transition(name, STATE_OPEN, STATE_DONE, trigger, Optional.empty(), guardMessage, label);
    }
}
